#!/usr/bin/env python3
"""
Pre-generate 100% offline natural Mandarin neural voice MP3 packs (4 voices x 48 clips = 192 files).
Uses edge-tts neural voices exclusively (no robotic macOS 'say' fallback).

Usage:
  .venv/bin/python scripts/generate_audio.py
  .venv/bin/python scripts/generate_audio.py --only xiaoxiao
  .venv/bin/python scripts/generate_audio.py --force
"""
import argparse
import asyncio
import sys
from pathlib import Path

OUT_ROOT = Path(__file__).resolve().parent.parent / "public" / "audio"

VOICE_PACKS = {
    "xiaoxiao": {
        "label": "温柔女声",
        "voice": "zh-CN-XiaoxiaoNeural",
        "rate": "+0%",
        "pitch": "+0Hz",
    },
    "xiaoyi": {
        "label": "活泼女声",
        "voice": "zh-CN-XiaoyiNeural",
        "rate": "+0%",
        "pitch": "+0Hz",
    },
    "yunxia": {
        "label": "可爱童声",
        "voice": "zh-CN-YunxiaNeural",
        "rate": "+0%",
        "pitch": "+0Hz",
    },
    "yunxi": {
        "label": "温暖男声",
        "voice": "zh-CN-YunxiNeural",
        "rate": "+0%",
        "pitch": "+0Hz",
    },
}

VOICE_LINES = {
    # Sound test
    "sys_sound_test": "你好呀，我是乖乖兔！今天早上我们一起开心出发去幼儿园吧！",
    # System cues
    "sys_board_idle_ask": "接下来我们先做哪一件呀？来屏幕前点一下告诉我吧。",
    "sys_deadline_10m": "离出发还有十分钟啦，我们加油收尾哦。",
    "sys_deadline_5m": "离校车出发还有最后五分钟啦，准备去穿鞋子背书包咯。",
    "sys_tight_schedule_cheer": "时间稍微有点紧啦，我和你一起抓紧一点，还能赶上校车哦！",
    "sys_overtime_gentle": "这一步时间到啦，做好记得来拍拍我收尾哦。",
    "sys_toilet_8m_check": "需要爸爸妈妈帮忙擦屁股吗？上完记得冲水洗洗手再出来哦。",
    "sys_depart_ontime": "太棒啦！我们准时坐上校车出发咯，下午放学回来给你讲探险故事！",
    "sys_depart_late": "今天校车先开走啦，乖乖兔背好书包自己走路去幼儿园，明天我们早一点再一起坐校车！",
    # 1. wakeup
    "wakeup_start": "早上好呀，太阳出来啦！快走出房间拍拍我，叫醒乖乖兔起床吧。",
    "wakeup_done": "哇，你这么快就起床啦，乖乖兔也掀开小被子坐起来咯！",
    # 2. dress
    "dress_start": "现在我们一起换衣服吧，乖乖兔也把小裤子和上衣拿出来啦。",
    "dress_mid": "乖乖兔穿好小裤子啦，开始套上衣咯，你穿到哪一步啦？",
    "dress_last": "还剩最后一分钟，看看袜子和衣领整理好了吗？",
    "dress_done": "衣服穿得真精神！乖乖兔也穿得整整齐齐啦。",
    # 3. wash
    "wash_start": "我们去洗漱台刷牙洗脸吧，把小牙齿刷得白白的。",
    "wash_mid": "乖乖兔刷完牙开始漱口洗小脸啦，你也记得把泡沫冲干净哦。",
    "wash_last": "还有一分钟，拿小毛巾把脸蛋和小手擦干吧。",
    "wash_done": "脸蛋亮晶晶、牙齿白又香，真干净呀！",
    # 4. toilet
    "toilet_start": "不着急慢慢来，乖乖兔在旁边安安静静看画书陪着你。",
    "toilet_done": "冲冲水，再搓搓肥皂泡泡把小手洗干净，做得真好！",
    # 5. breakfast
    "breakfast_start": "开饭啦，坐下来安安静静吃早点吧，乖乖兔也系好小围兜咯。",
    "breakfast_mid": "乖乖兔已经吃掉半碗早点啦，专心一口一口吃真香呀。",
    "breakfast_last": "早点还剩最后一分钟啦，吃完最后几口拿纸巾擦擦小嘴巴吧。",
    "breakfast_done": "小肚子吃得饱饱的，今天一整天都有力气啦！",
    # 6. shoes
    "shoes_start": "最后一关啦，去门口穿上鞋子、背好小书包，看看小水壶带齐了吗？",
    "shoes_last": "还剩一分钟就要出发咯，背好小书包来拍拍我出发吧！",
    "shoes_done": "小书包小水壶都带齐啦，我们开心去上幼儿园咯！",
    # 20 Distinct 30-second Forest Kindergarten Adventure Stories
    "story_01": "今天乖乖兔坐着黄色小校车来到森林幼儿园，和小松鼠一起在院子里捡了五片形状不一样的落叶，拼成了一只展翅飞翔的小蝴蝶。老师夸乖乖兔看得真仔细，它还把最漂亮的一片红叶夹进画册带回来送给你呢！",
    "story_02": "今天在森林幼儿园的音乐课上，小刺猬敲小鼓，乖乖兔摇着清脆的小铃铛，大家围成圆圈唱早安歌。刚开始小熊有点害羞不敢张嘴，乖乖兔牵着它的手一起拍拍手，整个教室都充满了笑声！",
    "story_03": "今天上午阳光暖洋洋的，乖乖兔背着小水壶去幼儿园菜园浇水。哇，上周种下的小萝卜居然冒出了两片嫩绿的小芽！乖乖兔轻轻给小苗喝饱水，约好明天还要准时去看看它长高了没有。",
    "story_04": "今天午点心时间，山羊老师端出了香喷喷的南瓜小饼干。乖乖兔先去洗手池认认真真搓了泡泡把手洗干净，还帮小鸭子递了小餐盘。自己动手吃点心，连最后一颗小碎屑都吃得干干净净！",
    "story_05": "今天森林幼儿园下了一阵温柔的太阳雨，雨一停，天空挂起了一道七彩大彩虹！乖乖兔穿着小雨靴在浅浅的水洼边观察小蜗牛慢慢爬过石头，小蜗牛伸出触角，好像在和准时上学的乖乖兔打招呼呢。",
    "story_06": "今天美术课上，乖乖兔用胡萝卜印章蘸上橙色和绿色的颜料，在白纸上盖出了一大片开满花朵的小草地。不小心沾了一点颜料在条纹小手上，它马上自己去洗漱台洗得干干净净，一点都没弄脏衣服。",
    "story_07": "今天幼儿园搭积木角真热闹呀！乖乖兔和小狐狸分工合作，你搭底座、我搭高塔，搭出了一座能停小校车的彩色钟楼。放学收拾的时候，它们又把每一块积木按颜色送回了盒子里。",
    "story_08": "今天森林操场上吹起了暖风，兔老师带着大家玩蒲公英降落伞。乖乖兔深深吸一口气轻轻一吹，白色的小绒毛飞过小木桥，落在了温暖的草坡上，明年那里一定也会开出黄色的小花。",
    "story_09": "今天乖乖兔在幼儿园图书角发现了一本会翻出立体小房子的绘本。它安安静静坐在软垫上从第一页看到最后一页，还学会了怎么帮迷路的小蜜蜂找到回蜂巢的路，回来就迫不及待讲给你听啦。",
    "story_10": "今天幼儿园举办小小厨师日，大家一起动手捏饭团。乖乖兔把白白软软的米饭团成圆圆的小月亮形状，撒上海苔碎，一口咬下去又香又甜。它说谢谢每天早上准时带它出门的你呀！",
    "story_11": "今天在大树滑梯旁边，乖乖兔排着队等小乌龟慢慢爬上台阶，一点都没挤也没催。轮到乖乖兔滑下来的时候，长耳朵在风里扑扇扑扇，像坐了一趟森林小飞船一样开心！",
    "story_12": "今天自然角里来了一只毛茸茸的小蚕宝宝，乖乖兔屏住呼吸轻轻铺上新鲜的桑叶，听见蚕宝宝吃叶子发出沙沙沙的细小声音，就像春天的雨滴落在树叶上一样好听。",
    "story_13": "今天森林幼儿园练习穿绳小手工，乖乖兔拿着木头大珠子，一颗红、一颗黄、一颗蓝，耐心地穿成了一串彩色手链。虽然第一颗穿歪了两次，但它没有着急，慢慢试第三次就成功啦！",
    "story_14": "今天午睡醒来后，乖乖兔自己把小被子折成方方正正的豆腐块，还自己穿好了小鞋子。猫头鹰老师在它的早安卡上盖了一枚闪亮的小月亮印章，正好和它肚皮上的小月亮一模一样呢！",
    "story_15": "今天幼儿园去后山小树林散步，大家听见树梢上传来笃笃笃的敲门声。抬头一看，原来是啄木鸟医生正在帮老橡树捉虫子呢！乖乖兔轻轻挥挥手，没有大声吵到啄木鸟工作。",
    "story_16": "今天沙池游戏时间，乖乖兔和小河马一起用小桶装满湿润的沙子，扣出了一座有城门和小桥的沙子城堡，还在城堡顶上插了一片金黄的银杏叶当小旗子，真是太有成就感啦！",
    "story_17": "今天幼儿园玩传声筒游戏，小动物们排成一排说悄悄话。传到乖乖兔耳朵边的时候，原来口令是：每天早睡早起身体好！乖乖兔一字不差地传给了下一位小伙伴，大家都鼓起掌来。",
    "story_18": "今天刮起了凉爽的微风，大家在草地上捡松果放到竹篮里，准备留给冬天的小松鼠当粮食。乖乖兔找到了最大最圆的一颗松果，闻起来还有一股淡淡的松树清香呢。",
    "story_19": "今天在幼儿园的手影小剧场里，老师点亮温暖的小台灯，乖乖兔竖起两只圆圆的长耳朵，在白幕布上投出一只活灵活现的大兔子影子，动动左耳、动动右耳，把大家都逗笑啦！",
    "story_20": "今天星期五小联欢，森林幼儿园的每个小动物都分享了一件开心的事。乖乖兔骄傲地告诉大家：我的小主人每天早上都能自己穿衣服、刷牙洗脸，准时带我来上幼儿园，是我最棒的好朋友！",
}


async def synth_one_with_retry(
    sem: asyncio.Semaphore,
    pack_id: str,
    cfg: dict,
    key: str,
    text: str,
    out_path: Path,
    max_attempts: int = 6,
):
    import edge_tts

    tmp_path = out_path.with_suffix(".mp3.tmp")
    last_exc = None
    for attempt in range(1, max_attempts + 1):
        try:
            async with sem:
                comm = edge_tts.Communicate(
                    text,
                    voice=cfg["voice"],
                    rate=cfg["rate"],
                    pitch=cfg["pitch"],
                )
                await asyncio.wait_for(comm.save(str(tmp_path)), timeout=25)
                if tmp_path.exists() and tmp_path.stat().st_size > 2000:
                    tmp_path.replace(out_path)
                    return
                raise RuntimeError(f"Empty or truncated audio produced for {pack_id}/{key}")
        except Exception as exc:
            last_exc = exc
            tmp_path.unlink(missing_ok=True)
            backoff = min(8.0, 0.8 * attempt)
            print(
                f"  [retry {attempt}/{max_attempts}] {pack_id}/{key}: {type(exc).__name__} - sleeping {backoff:.1f}s",
                flush=True,
            )
            await asyncio.sleep(backoff)
    raise RuntimeError(f"Failed to synthesize {pack_id}/{key} after {max_attempts} attempts: {last_exc}")


async def generate_packs(selected_packs: list, force: bool):
    sem = asyncio.Semaphore(3)
    total_generated = 0
    for pack_id in selected_packs:
        cfg = VOICE_PACKS[pack_id]
        pack_dir = OUT_ROOT / pack_id
        pack_dir.mkdir(parents=True, exist_ok=True)
        tasks = []
        for key, text in VOICE_LINES.items():
            out_path = pack_dir / f"{key}.mp3"
            if not force and out_path.exists() and out_path.stat().st_size > 2000:
                continue
            tasks.append(synth_one_with_retry(sem, pack_id, cfg, key, text, out_path))
        print(
            f"[{pack_id}] {cfg['label']} ({cfg['voice']}): synthesizing {len(tasks)}/{len(VOICE_LINES)} clips...",
            flush=True,
        )
        if tasks:
            await asyncio.gather(*tasks)
            total_generated += len(tasks)
        print(f"[{pack_id}] done ({len(VOICE_LINES)} files ready).", flush=True)
    return total_generated


def main():
    parser = argparse.ArgumentParser(description="Generate natural neural Mandarin voice packs via edge-tts.")
    parser.add_argument(
        "--only",
        nargs="+",
        choices=list(VOICE_PACKS.keys()),
        help="Only generate specified voice pack(s).",
    )
    parser.add_argument("--force", action="store_true", help="Re-synthesize existing valid files.")
    args = parser.parse_args()

    try:
        import edge_tts  # noqa: F401
    except ImportError:
        print(
            "ERROR: edge-tts is not installed in this Python environment.\n"
            "Run with: .venv/bin/python scripts/generate_audio.py",
            file=sys.stderr,
        )
        sys.exit(1)

    selected = args.only or list(VOICE_PACKS.keys())
    generated = asyncio.run(generate_packs(selected, force=args.force))
    print(f"All done! Newly generated {generated} neural MP3 files across {len(selected)} voice packs.")


if __name__ == "__main__":
    main()
