import type { ActiveRunningEvent, BufferValidationResult, EventDefinition, FlowDefinition } from './types';
import { parseClockOnDate } from './holidayCalendar';

export function validateFlowBuffer(flow:FlowDefinition,eventsMap:Record<string,EventDefinition>):BufferValidationResult {
  const [sh,sm]=flow.startClock.split(':').map(Number); const [dh,dm]=flow.deadlineClock.split(':').map(Number);
  const windowMinutes=(dh*60+dm)-(sh*60+sm);
  const required=flow.items.filter(i=>eventsMap[i.eventId]?.role==='required').map(i=>eventsMap[i.eventId]);
  const requiredPlannedMinutes=required.reduce((sum,e)=>sum+e.plannedMin,0); const requiredMinFloorMinutes=required.reduce((sum,e)=>sum+e.minFloorMin,0);
  const bufferMinutes=windowMinutes-requiredPlannedMinutes; const isValid=bufferMinutes>=0; const hasEnoughBuffer=bufferMinutes>=3;
  const warningMessage=!isValid?'必消事件预计总时长超过出门时间窗口，请调早开局时间或缩短事件时长。':!hasEnoughBuffer?'建议留出至少 3～5 分钟机动余量供走动与如厕使用':null;
  return {windowMinutes,requiredPlannedMinutes,requiredMinFloorMinutes,bufferMinutes,isValid,hasEnoughBuffer,warningMessage};
}

export function computeEffectiveEventDurationMs(params:{targetEventId:string;nowMs:number;dateKey:string;flow:FlowDefinition;eventsMap:Record<string,EventDefinition>;completedRequiredIds:string[];parentSkippedRequiredIds:string[]}):{durationMs:number;wasCompressed:boolean;tightBeyondFloor:boolean} {
  const target=params.eventsMap[params.targetEventId]; if(!target) throw new Error(`未知事件：${params.targetEventId}`);
  const planned=target.plannedMin*60_000;
  if(target.role!=='required') return {durationMs:planned,wasCompressed:false,tightBeyondFloor:false};
  const pending=params.flow.items.map(i=>params.eventsMap[i.eventId]).filter((event):event is EventDefinition=>!!event&&event.role==='required'&&!params.completedRequiredIds.includes(event.id)&&!params.parentSkippedRequiredIds.includes(event.id));
  const remaining=params.flow.items.some(i=>i.eventId===target.id)&&pending.some(e=>e.id===target.id);
  if(!remaining) return {durationMs:planned,wasCompressed:false,tightBeyondFloor:false};
  const remainingToDeadlineMs=parseClockOnDate(params.dateKey,params.flow.deadlineClock)-params.nowMs;
  const totalPlanned=pending.reduce((s,e)=>s+e.plannedMin*60_000,0); const totalFloor=pending.reduce((s,e)=>s+e.minFloorMin*60_000,0);
  if(remainingToDeadlineMs>=totalPlanned) return {durationMs:planned,wasCompressed:false,tightBeyondFloor:false};
  if(remainingToDeadlineMs<=totalFloor) return {durationMs:target.minFloorMin*60_000,wasCompressed:true,tightBeyondFloor:true};
  const compressible=totalPlanned-totalFloor; const available=remainingToDeadlineMs-totalFloor;
  const targetFloor=target.minFloorMin*60_000; const targetFlex=planned-targetFloor;
  const raw=targetFloor+targetFlex*(available/compressible); const rounded=Math.round(raw/30_000)*30_000;
  const durationMs=Math.max(targetFloor,Math.min(planned,rounded));
  return {durationMs,wasCompressed:durationMs<planned,tightBeyondFloor:false};
}

export function computeActiveCircleSnapshot(active:ActiveRunningEvent,eventDef:EventDefinition,nowMs:number) {
  const endAt=active.isPausedByParent&&active.pausedAtMs!==null?active.pausedAtMs:nowMs;
  const elapsedMs=Math.max(0,active.priorElapsedMs+endAt-active.startedAtMs); const totalMs=active.effectiveDurationMs+active.addedManualMs;
  const remainingMs=Math.max(0,totalMs-elapsedMs); const progressRatio=Math.min(1,elapsedMs/Math.max(1,totalMs)); const isOvertime=elapsedMs>=totalMs;
  const colorState=isOvertime||remainingMs<=60_000?'gentle_orange':progressRatio<0.5?'calm_green':'warm_yellow';
  const stageIndex=eventDef.stageCount===2?(progressRatio<0.5?0:1):(progressRatio<1/3?0:progressRatio<2/3?1:2);
  return {elapsedMs,totalMs,remainingMs,progressRatio,isOvertime,colorState,stageIndex} as const;
}
