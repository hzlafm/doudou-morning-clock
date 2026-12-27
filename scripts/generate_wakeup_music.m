// Generates a warm, cheerful Orff-style kindergarten wake-up song (幼儿园起床歌)
// completely offline using macOS AVAudioEngine + Apple DLS / GarageBand sampled instruments.
//
// Usage:
//   clang -O2 -fobjc-arc -framework Foundation -framework AVFoundation -framework AudioToolbox \
//     scripts/generate_wakeup_music.m -o /tmp/gen_wakeup && \
//   /tmp/gen_wakeup /tmp/kindergarten_wakeup.wav && \
//   ffmpeg -y -i /tmp/kindergarten_wakeup.wav \
//     -af "highpass=f=45,lowpass=f=13500,loudnorm=I=-16:TP=-1.5:LRA=9" \
//     -ar 44100 -ac 2 -b:a 128k public/music/kindergarten_wakeup.mp3

#import <Foundation/Foundation.h>
#import <AVFoundation/AVFoundation.h>
#import <AudioToolbox/AudioToolbox.h>

enum {
    T_GLOCK = 0,
    T_CELESTA = 1,
    T_MARIMBA = 2,
    T_PIANO = 3,
    T_GUITAR = 4,
    T_FLUTE = 5,
    T_BASS = 6,
    T_PERC = 7,
    NUM_TRACKS = 8
};

typedef struct {
    int track;
    double beat;
    double duration;
    uint8_t midi;
    uint8_t velocity;
} NoteEvent;

typedef struct {
    int64_t frame;
    int track;
    int isNoteOn;
    uint8_t midi;
    uint8_t velocity;
} SampleMidiEvent;

static NoteEvent gNotes[4096];
static int gNoteCount = 0;

static uint8_t noteMidi(const char *name) {
    int semi = 0;
    int i = 0;
    switch (name[0]) {
        case 'C': semi = 0; break;
        case 'D': semi = 2; break;
        case 'E': semi = 4; break;
        case 'F': semi = 5; break;
        case 'G': semi = 7; break;
        case 'A': semi = 9; break;
        case 'B': semi = 11; break;
        default: semi = 0; break;
    }
    i = 1;
    if (name[i] == '#') { semi += 1; i++; }
    else if (name[i] == 'b') { semi -= 1; i++; }
    int oct = atoi(name + i);
    return (uint8_t)((oct + 1) * 12 + semi);
}

static void addNote(int track, double beat, double dur, uint8_t midi, uint8_t vel) {
    if (gNoteCount >= 4096) return;
    gNotes[gNoteCount++] = (NoteEvent){ track, beat, dur, midi, vel };
}

static void addChord(int track, double beat, double dur, const char **names, int count, uint8_t vel, double strum) {
    for (int i = 0; i < count; i++) {
        double d = dur - i * strum;
        if (d < 0.1) d = 0.1;
        addNote(track, beat + i * strum, d, noteMidi(names[i]), vel);
    }
}

typedef struct {
    const char *bass1;
    const char *bass2;
    const char *chord[4];
    int chordCount;
    const char *marimba[3];
} BarHarmony;

static void addAccompanimentBar(double barStart, BarHarmony h, int energy) {
    uint8_t b1 = noteMidi(h.bass1);
    uint8_t b2 = noteMidi(h.bass2);
    addNote(T_BASS, barStart + 0.0, 0.75, b1, energy >= 2 ? 84 : 76);
    addNote(T_BASS, barStart + 2.0, 0.75, b2, energy >= 2 ? 80 : 72);
    if (energy >= 2) {
        addNote(T_BASS, barStart + 3.5, 0.40, b2, 66);
    }

    addChord(T_PIANO, barStart + 0.0, 1.20, h.chord, h.chordCount, energy >= 2 ? 64 : 56, 0.02);
    addChord(T_PIANO, barStart + 2.0, 1.00, h.chord, h.chordCount, energy >= 2 ? 60 : 52, 0.02);

    uint8_t gVel = energy >= 2 ? 66 : 58;
    addChord(T_GUITAR, barStart + 1.0, 0.45, h.chord, h.chordCount, gVel, 0.025);
    addChord(T_GUITAR, barStart + 2.5, 0.35, h.chord, h.chordCount, (uint8_t)(gVel - 8), 0.02);
    addChord(T_GUITAR, barStart + 3.0, 0.45, h.chord, h.chordCount, gVel, 0.025);

    uint8_t mVel = energy >= 2 ? 78 : 70;
    uint8_t m0 = noteMidi(h.marimba[0]);
    uint8_t m1 = noteMidi(h.marimba[1]);
    uint8_t m2 = noteMidi(h.marimba[2]);
    addNote(T_MARIMBA, barStart + 0.0, 0.45, m0, mVel);
    addNote(T_MARIMBA, barStart + 0.5, 0.40, m1, (uint8_t)(mVel - 8));
    addNote(T_MARIMBA, barStart + 1.0, 0.45, m2, mVel);
    addNote(T_MARIMBA, barStart + 1.5, 0.40, m1, (uint8_t)(mVel - 10));
    addNote(T_MARIMBA, barStart + 2.0, 0.45, m0, mVel);
    addNote(T_MARIMBA, barStart + 2.5, 0.40, m2, (uint8_t)(mVel - 6));
    addNote(T_MARIMBA, barStart + 3.0, 0.45, m1, mVel);
    addNote(T_MARIMBA, barStart + 3.5, 0.40, m2, (uint8_t)(mVel - 8));

    // Gentle Orff woodblocks + shaker
    addNote(T_PERC, barStart + 0.0, 0.2, 77, 56);
    addNote(T_PERC, barStart + 1.0, 0.2, 76, 62);
    addNote(T_PERC, barStart + 2.0, 0.2, 77, 54);
    addNote(T_PERC, barStart + 3.0, 0.2, 76, 64);

    for (int s = 0; s < 8; s++) {
        uint8_t acc = (s % 2 == 0) ? 46 : 36;
        addNote(T_PERC, barStart + s * 0.5, 0.15, 70, acc);
    }

    if (energy >= 2) {
        addNote(T_PERC, barStart + 1.0, 0.25, 54, 52);
        addNote(T_PERC, barStart + 3.0, 0.25, 54, 56);
    }
}

typedef struct {
    double beat;
    double dur;
    const char *pitch;
    uint8_t vel;
} MelodyNote;

static void buildScore(void) {
    // INTRO (Bars 1-2, beats 0..8)
    const MelodyNote introArp[] = {
        {0.0, 0.9, "F4", 58}, {0.5, 0.9, "A4", 62}, {1.0, 0.9, "C5", 66}, {1.5, 0.9, "F5", 70},
        {2.0, 0.9, "A5", 74}, {2.5, 0.9, "C6", 78}, {3.0, 0.9, "F6", 82}, {3.5, 0.9, "C6", 70},
        {4.0, 0.9, "D6", 76}, {4.5, 0.9, "C6", 72}, {5.0, 0.9, "A5", 74}, {5.5, 0.9, "G5", 70},
        {6.0, 0.9, "F5", 76}, {6.5, 0.9, "A5", 78}, {7.0, 0.9, "C6", 82},
    };
    for (size_t i = 0; i < sizeof(introArp)/sizeof(introArp[0]); i++) {
        addNote(T_CELESTA, introArp[i].beat, introArp[i].dur, noteMidi(introArp[i].pitch), introArp[i].vel);
    }
    addNote(T_GLOCK, 0.0, 1.5, noteMidi("F5"), 64);
    addNote(T_GLOCK, 2.0, 1.5, noteMidi("A5"), 70);
    addNote(T_GLOCK, 4.0, 1.5, noteMidi("Bb5"), 72);
    addNote(T_GLOCK, 6.0, 1.5, noteMidi("C6"), 76);

    const char *cFmaj[] = {"F3", "A3", "C4", "F4"};
    const char *cBb[] = {"Bb3", "D4", "F4"};
    const char *cC7[] = {"C3", "G3", "Bb3", "E4"};
    addChord(T_PIANO, 0.0, 3.8, cFmaj, 4, 52, 0.05);
    addChord(T_PIANO, 4.0, 1.8, cBb, 3, 56, 0.04);
    addChord(T_PIANO, 6.0, 1.8, cC7, 4, 58, 0.04);

    addNote(T_PERC, 0.0, 1.5, 81, 56);
    addNote(T_PERC, 4.0, 1.5, 81, 60);
    addNote(T_PERC, 6.0, 0.25, 76, 58);
    addNote(T_PERC, 6.5, 0.25, 77, 54);
    addNote(T_PERC, 7.0, 0.25, 76, 62);
    addNote(T_PERC, 7.5, 0.25, 76, 66);

    // HARMONY A (8 bars)
    const BarHarmony harmA[8] = {
        {"F2", "C3", {"F3", "A3", "C4", NULL}, 3, {"F4", "A4", "C5"}},
        {"F2", "C3", {"F3", "A3", "C4", NULL}, 3, {"A4", "C5", "F5"}},
        {"G2", "D3", {"G3", "Bb3", "D4", NULL}, 3, {"G4", "Bb4", "D5"}},
        {"C3", "G2", {"G3", "Bb3", "C4", "E4"}, 4, {"G4", "C5", "E5"}},
        {"Bb2", "F2", {"F3", "Bb3", "D4", NULL}, 3, {"F4", "Bb4", "D5"}},
        {"A2", "F2", {"F3", "A3", "C4", NULL}, 3, {"F4", "A4", "C5"}},
        {"G2", "C3", {"G3", "Bb3", "C4", "E4"}, 4, {"G4", "Bb4", "C5"}},
        {"F2", "C3", {"F3", "A3", "C4", NULL}, 3, {"F4", "A4", "C5"}},
    };

    const MelodyNote melA[] = {
        // Phrase 1
        {0.0, 0.70, "C6", 92}, {0.75, 0.25, "D6", 86}, {1.0, 0.45, "C6", 90}, {1.5, 0.45, "A5", 88},
        {2.0, 0.45, "C6", 92}, {2.5, 0.45, "A5", 86}, {3.0, 0.90, "F5", 90},
        {4.0, 0.45, "F5", 86}, {4.5, 0.45, "G5", 88}, {5.0, 0.45, "A5", 92}, {5.5, 0.45, "C6", 94},
        {6.0, 0.90, "A5", 90}, {7.0, 0.85, "F5", 86},
        // Phrase 2
        {8.0, 0.45, "G5", 90}, {8.5, 0.45, "G5", 88}, {9.0, 0.45, "A5", 92}, {9.5, 0.45, "Bb5", 94},
        {10.0, 0.70, "D6", 95}, {10.75, 0.25, "C6", 88}, {11.0, 0.90, "Bb5", 90},
        {12.0, 0.45, "C6", 94}, {12.5, 0.45, "A5", 90}, {13.0, 0.45, "G5", 90}, {13.5, 0.45, "A5", 92},
        {14.0, 1.70, "C6", 94},
        // Phrase 3
        {16.0, 0.70, "D6", 96}, {16.75, 0.25, "F6", 94}, {17.0, 0.45, "D6", 92}, {17.5, 0.45, "C6", 90},
        {18.0, 0.45, "D6", 94}, {18.5, 0.45, "C6", 90}, {19.0, 0.90, "Bb5", 90},
        {20.0, 0.45, "C6", 94}, {20.5, 0.45, "D6", 92}, {21.0, 0.45, "C6", 92}, {21.5, 0.45, "A5", 90},
        {22.0, 0.90, "C6", 94}, {23.0, 0.85, "A5", 88},
        // Phrase 4
        {24.0, 0.45, "G5", 90}, {24.5, 0.45, "A5", 92}, {25.0, 0.45, "Bb5", 94}, {25.5, 0.45, "G5", 88},
        {26.0, 0.45, "A5", 92}, {26.5, 0.45, "C6", 96}, {27.0, 0.90, "G5", 90},
        {28.0, 0.45, "A5", 92}, {28.5, 0.45, "G5", 90}, {29.0, 0.45, "F5", 92}, {29.5, 0.45, "A5", 94},
        {30.0, 1.75, "F5", 94},
    };

    const MelodyNote fluteFillsA1[] = {
        {7.0, 0.30, "C6", 70}, {7.33, 0.30, "D6", 74}, {7.66, 0.30, "C6", 72},
        {15.0, 0.35, "E6", 72}, {15.5, 0.40, "C6", 70},
        {23.0, 0.30, "A5", 70}, {23.33, 0.30, "C6", 74}, {23.66, 0.30, "D6", 76},
        {31.0, 0.40, "C6", 74}, {31.5, 0.40, "F6", 78},
    };

    // Section A1 (beats 8..40) and Reprise A2 (beats 72..104)
    for (int rep = 0; rep < 2; rep++) {
        double startBeat = (rep == 0) ? 8.0 : 72.0;
        for (int b = 0; b < 8; b++) {
            addAccompanimentBar(startBeat + b * 4.0, harmA[b], rep == 1 ? 2 : 1);
        }
        for (size_t i = 0; i < sizeof(melA)/sizeof(melA[0]); i++) {
            uint8_t p = noteMidi(melA[i].pitch);
            addNote(T_GLOCK, startBeat + melA[i].beat, melA[i].dur, p, melA[i].vel);
            addNote(T_CELESTA, startBeat + melA[i].beat, melA[i].dur + 0.15, p, (uint8_t)(melA[i].vel * 0.72));
            if (rep == 1) {
                addNote(T_FLUTE, startBeat + melA[i].beat, melA[i].dur, p, (uint8_t)(melA[i].vel * 0.78));
            }
        }
        if (rep == 0) {
            for (size_t i = 0; i < sizeof(fluteFillsA1)/sizeof(fluteFillsA1[0]); i++) {
                addNote(T_FLUTE, startBeat + fluteFillsA1[i].beat, fluteFillsA1[i].dur, noteMidi(fluteFillsA1[i].pitch), fluteFillsA1[i].vel);
            }
        }
        addNote(T_PERC, startBeat + 0.0, 1.0, 81, 62);
        addNote(T_PERC, startBeat + 16.0, 1.0, 81, 66);
        addNote(T_PERC, startBeat + 30.0, 1.2, 81, 68);
    }

    // Section B (Chorus - beats 40..72)
    const BarHarmony harmB[8] = {
        {"Bb2", "F2", {"F3", "Bb3", "D4", NULL}, 3, {"F4", "Bb4", "D5"}},
        {"F2", "C3", {"F3", "A3", "C4", NULL}, 3, {"F4", "A4", "C5"}},
        {"G2", "D3", {"G3", "Bb3", "D4", NULL}, 3, {"G4", "Bb4", "D5"}},
        {"C3", "G2", {"G3", "Bb3", "C4", "E4"}, 4, {"G4", "C5", "E5"}},
        {"Bb2", "F2", {"F3", "Bb3", "D4", NULL}, 3, {"F4", "Bb4", "D5"}},
        {"D3", "A2", {"F3", "A3", "D4", NULL}, 3, {"F4", "A4", "D5"}},
        {"G2", "C3", {"G3", "Bb3", "C4", "E4"}, 4, {"G4", "Bb4", "E5"}},
        {"F2", "C3", {"F3", "A3", "C4", NULL}, 3, {"F4", "A4", "C5"}},
    };

    const MelodyNote melB[] = {
        {0.0, 0.45, "D6", 94}, {0.5, 0.45, "D6", 92}, {1.0, 0.45, "F6", 96}, {1.5, 0.45, "D6", 92},
        {2.0, 0.70, "C6", 94}, {2.75, 0.25, "D6", 88}, {3.0, 0.90, "C6", 92},
        {4.0, 0.45, "A5", 90}, {4.5, 0.45, "C6", 94}, {5.0, 0.45, "D6", 96}, {5.5, 0.45, "C6", 92},
        {6.0, 1.65, "A5", 90},

        {8.0, 0.45, "Bb5", 92}, {8.5, 0.45, "Bb5", 90}, {9.0, 0.45, "D6", 94}, {9.5, 0.45, "C6", 92},
        {10.0, 0.45, "Bb5", 90}, {10.5, 0.45, "A5", 90}, {11.0, 0.90, "G5", 90},
        {12.0, 0.45, "A5", 92}, {12.5, 0.45, "Bb5", 94}, {13.0, 0.45, "C6", 96}, {13.5, 0.45, "A5", 92},
        {14.0, 1.65, "G5", 92},

        {16.0, 0.45, "D6", 96}, {16.5, 0.45, "D6", 94}, {17.0, 0.45, "F6", 98}, {17.5, 0.45, "D6", 94},
        {18.0, 0.45, "C6", 94}, {18.5, 0.45, "D6", 94}, {19.0, 0.90, "C6", 92},
        {20.0, 0.45, "A5", 92}, {20.5, 0.45, "A5", 90}, {21.0, 0.45, "D6", 96}, {21.5, 0.45, "C6", 94},
        {22.0, 1.65, "A5", 92},

        {24.0, 0.45, "G5", 92}, {24.5, 0.45, "A5", 94}, {25.0, 0.45, "Bb5", 94}, {25.5, 0.45, "C6", 96},
        {26.0, 0.45, "D6", 98}, {26.5, 0.45, "C6", 94}, {27.0, 0.90, "G5", 92},
        {28.0, 0.45, "A5", 94}, {28.5, 0.45, "C6", 96}, {29.0, 0.45, "D6", 98}, {29.5, 0.45, "E6", 98},
        {30.0, 1.80, "F6", 100},
    };

    double bStart = 40.0;
    for (int b = 0; b < 8; b++) {
        addAccompanimentBar(bStart + b * 4.0, harmB[b], 2);
    }
    for (size_t i = 0; i < sizeof(melB)/sizeof(melB[0]); i++) {
        uint8_t p = noteMidi(melB[i].pitch);
        addNote(T_FLUTE, bStart + melB[i].beat, melB[i].dur, p, (uint8_t)(melB[i].vel * 0.85));
        addNote(T_GLOCK, bStart + melB[i].beat, melB[i].dur, p, (uint8_t)(melB[i].vel * 0.85));
        addNote(T_CELESTA, bStart + melB[i].beat, melB[i].dur + 0.12, p, (uint8_t)(melB[i].vel * 0.60));
    }
    addNote(T_PERC, bStart + 0.0, 1.0, 81, 66);
    addNote(T_PERC, bStart + 16.0, 1.0, 81, 68);
    addNote(T_PERC, bStart + 30.0, 1.5, 81, 74);

    // Turnaround Outro (Bars 27-28, beats 104..112)
    double outStart = 104.0;
    BarHarmony outBar = {"Bb2", "C3", {"F3", "Bb3", "D4", NULL}, 3, {"F4", "Bb4", "D5"}};
    addAccompanimentBar(outStart, outBar, 1);

    const MelodyNote tag[] = {
        {0.0, 0.45, "D6", 88}, {0.5, 0.45, "C6", 86}, {1.0, 0.45, "Bb5", 84}, {1.5, 0.45, "A5", 84},
        {2.0, 0.45, "G5", 84}, {2.5, 0.45, "A5", 86}, {3.0, 0.45, "C6", 90}, {3.5, 0.45, "E6", 88},
        {4.0, 2.20, "F6", 90},
    };
    for (size_t i = 0; i < sizeof(tag)/sizeof(tag[0]); i++) {
        uint8_t p = noteMidi(tag[i].pitch);
        addNote(T_GLOCK, outStart + tag[i].beat, tag[i].dur, p, tag[i].vel);
        addNote(T_CELESTA, outStart + tag[i].beat, tag[i].dur + 0.2, p, (uint8_t)(tag[i].vel * 0.72));
        addNote(T_FLUTE, outStart + tag[i].beat, tag[i].dur, p, (uint8_t)(tag[i].vel * 0.65));
    }
    addChord(T_PIANO, outStart + 4.0, 3.2, cFmaj, 4, 64, 0.04);
    addNote(T_BASS, outStart + 4.0, 2.5, noteMidi("F2"), 76);
    addNote(T_MARIMBA, outStart + 4.0, 1.5, noteMidi("F4"), 72);
    addNote(T_MARIMBA, outStart + 4.5, 1.5, noteMidi("A4"), 70);
    addNote(T_MARIMBA, outStart + 5.0, 2.0, noteMidi("C5"), 74);
    addNote(T_PERC, outStart + 4.0, 2.0, 81, 68);
}

static int compareEvents(const void *a, const void *b) {
    const SampleMidiEvent *ea = (const SampleMidiEvent *)a;
    const SampleMidiEvent *eb = (const SampleMidiEvent *)b;
    if (ea->frame < eb->frame) return -1;
    if (ea->frame > eb->frame) return 1;
    if (ea->isNoteOn != eb->isNoteOn) return ea->isNoteOn - eb->isNoteOn; // noteOff before noteOn
    return 0;
}

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        if (argc < 2) {
            fprintf(stderr, "Usage: %s <output.wav>\n", argv[0]);
            return 1;
        }
        NSString *outPath = [NSString stringWithUTF8String:argv[1]];
        NSURL *dlsURL = [NSURL fileURLWithPath:@"/System/Library/Components/CoreAudio.component/Contents/Resources/gs_instruments.dls"];
        NSURL *gbFluteURL = [NSURL fileURLWithPath:@"/Library/Application Support/GarageBand/Instrument Library/Sampler/Sampler Instruments/iOS Instruments/Flute iOS KB.exs"];
        NSURL *gbGuitarURL = [NSURL fileURLWithPath:@"/Library/Application Support/GarageBand/Instrument Library/Sampler/Sampler Instruments/iOS Instruments/Acoustic Guitar KB.exs"];

        buildScore();

        double bpm = 114.0;
        double secPerBeat = 60.0 / bpm;
        double totalBeats = 112.0;
        double totalSeconds = totalBeats * secPerBeat + 1.2;
        double sampleRate = 44100.0;

        AVAudioFormat *format = [[AVAudioFormat alloc] initStandardFormatWithSampleRate:sampleRate channels:2];
        AVAudioEngine *engine = [[AVAudioEngine alloc] init];
        AVAudioMixerNode *subMixer = [[AVAudioMixerNode alloc] init];
        AVAudioUnitReverb *reverb = [[AVAudioUnitReverb alloc] init];
        [reverb loadFactoryPreset:AVAudioUnitReverbPresetSmallRoom];
        reverb.wetDryMix = 18.0f;
        [engine attachNode:subMixer];
        [engine attachNode:reverb];
        [engine connect:subMixer to:reverb format:format];
        [engine connect:reverb to:engine.mainMixerNode format:format];

        typedef struct {
            int id;
            uint8_t program;
            BOOL isPerc;
            float volume;
            float pan;
            NSURL *exs;
        } TrackSpec;

        NSFileManager *fm = [NSFileManager defaultManager];
        TrackSpec specs[NUM_TRACKS] = {
            {T_GLOCK,   9,  NO,  0.56f, -0.08f, nil},
            {T_CELESTA, 8,  NO,  0.50f,  0.10f, nil},
            {T_MARIMBA, 12, NO,  0.84f, -0.20f, nil},
            {T_PIANO,   1,  NO,  0.60f,  0.18f, nil},
            {T_GUITAR,  24, NO,  0.62f,  0.26f, [fm fileExistsAtPath:gbGuitarURL.path] ? gbGuitarURL : nil},
            {T_FLUTE,   73, NO,  0.28f, -0.04f, [fm fileExistsAtPath:gbFluteURL.path] ? gbFluteURL : nil},
            {T_BASS,    45, NO,  0.74f,  0.00f, nil},
            {T_PERC,    0,  YES, 0.30f, -0.14f, nil},
        };

        AVAudioUnitSampler *samplers[NUM_TRACKS];
        NSError *err = nil;
        for (int i = 0; i < NUM_TRACKS; i++) {
            AVAudioUnitSampler *s = [[AVAudioUnitSampler alloc] init];
            [engine attachNode:s];
            [engine connect:s to:subMixer format:format];
            s.volume = specs[i].volume;
            s.pan = specs[i].pan;
            BOOL ok = NO;
            if (specs[i].exs != nil) {
                ok = [s loadInstrumentAtURL:specs[i].exs error:&err];
                if (!ok) {
                    err = nil;
                }
            }
            if (!ok) {
                uint8_t msb = specs[i].isPerc ? kAUSampler_DefaultPercussionBankMSB : kAUSampler_DefaultMelodicBankMSB;
                ok = [s loadSoundBankInstrumentAtURL:dlsURL
                                             program:specs[i].program
                                             bankMSB:msb
                                             bankLSB:kAUSampler_DefaultBankLSB
                                               error:&err];
            }
            if (!ok) {
                fprintf(stderr, "Failed to load track %d: %s\n", i, [[err localizedDescription] UTF8String]);
                return 1;
            }
            samplers[i] = s;
        }

        int evCount = gNoteCount * 2;
        SampleMidiEvent *events = (SampleMidiEvent *)malloc(sizeof(SampleMidiEvent) * (size_t)evCount);
        for (int i = 0; i < gNoteCount; i++) {
            int64_t onF = (int64_t)(gNotes[i].beat * secPerBeat * sampleRate);
            int64_t offF = (int64_t)((gNotes[i].beat + gNotes[i].duration) * secPerBeat * sampleRate);
            events[i * 2] = (SampleMidiEvent){ onF, gNotes[i].track, 1, gNotes[i].midi, gNotes[i].velocity };
            events[i * 2 + 1] = (SampleMidiEvent){ offF, gNotes[i].track, 0, gNotes[i].midi, 0 };
        }
        qsort(events, (size_t)evCount, sizeof(SampleMidiEvent), compareEvents);

        AVAudioFrameCount maxBlock = 512;
        if (![engine enableManualRenderingMode:AVAudioEngineManualRenderingModeOffline
                                        format:format
                             maximumFrameCount:maxBlock
                                         error:&err]) {
            fprintf(stderr, "enableManualRenderingMode failed: %s\n", [[err localizedDescription] UTF8String]);
            return 1;
        }
        if (![engine startAndReturnError:&err]) {
            fprintf(stderr, "engine start failed: %s\n", [[err localizedDescription] UTF8String]);
            return 1;
        }

        NSDictionary *settings = @{
            AVFormatIDKey: @(kAudioFormatLinearPCM),
            AVSampleRateKey: @(sampleRate),
            AVNumberOfChannelsKey: @(2),
            AVLinearPCMBitDepthKey: @(16),
            AVLinearPCMIsFloatKey: @NO,
            AVLinearPCMIsBigEndianKey: @NO,
        };
        AVAudioFile *outFile = [[AVAudioFile alloc] initForWriting:[NSURL fileURLWithPath:outPath]
                                                          settings:settings
                                                             error:&err];
        if (!outFile) {
            fprintf(stderr, "AVAudioFile failed: %s\n", [[err localizedDescription] UTF8String]);
            return 1;
        }

        AVAudioPCMBuffer *buf = [[AVAudioPCMBuffer alloc] initWithPCMFormat:engine.manualRenderingFormat
                                                              frameCapacity:maxBlock];
        int64_t totalFrames = (int64_t)(totalSeconds * sampleRate);
        int64_t curFrame = 0;
        int evIdx = 0;

        while (curFrame < totalFrames) {
            while (evIdx < evCount && events[evIdx].frame <= curFrame) {
                SampleMidiEvent e = events[evIdx++];
                if (e.isNoteOn) {
                    [samplers[e.track] startNote:e.midi withVelocity:e.velocity onChannel:0];
                } else {
                    [samplers[e.track] stopNote:e.midi onChannel:0];
                }
            }
            int64_t toRender = totalFrames - curFrame;
            if (toRender > (int64_t)maxBlock) toRender = (int64_t)maxBlock;
            if (evIdx < evCount) {
                int64_t untilNext = events[evIdx].frame - curFrame;
                if (untilNext > 0 && untilNext < toRender) {
                    toRender = untilNext;
                }
            }
            AVAudioEngineManualRenderingStatus st =
                [engine renderOffline:(AVAudioFrameCount)toRender toBuffer:buf error:&err];
            if (st == AVAudioEngineManualRenderingStatusSuccess) {
                if (![outFile writeFromBuffer:buf error:&err]) {
                    fprintf(stderr, "write failed: %s\n", [[err localizedDescription] UTF8String]);
                    return 1;
                }
                curFrame += (int64_t)buf.frameLength;
            } else if (st == AVAudioEngineManualRenderingStatusError) {
                fprintf(stderr, "render error: %s\n", [[err localizedDescription] UTF8String]);
                return 1;
            }
        }

        [engine stop];
        free(events);
        printf("Rendered %.1fs kindergarten wake-up song (%d notes) -> %s\n", totalSeconds, gNoteCount, argv[1]);
    }
    return 0;
}
