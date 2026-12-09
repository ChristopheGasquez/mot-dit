import { TestBed } from '@angular/core/testing';

import { SettingsService } from './settings.service';
import { SoundService } from './sound.service';

/** Just what the service uses of Web Audio. */
class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  state = 'running';
  readonly destination = {};
  readonly gain = { gain: { value: 1 }, connect: vi.fn() };
  readonly sources: {
    buffer: unknown;
    connect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
  }[] = [];
  readonly resume = vi.fn(() => Promise.resolve());

  constructor() {
    FakeAudioContext.instances.push(this);
  }

  createGain() {
    return this.gain;
  }

  createBufferSource() {
    const source = { buffer: null as unknown, connect: vi.fn(), start: vi.fn() };
    this.sources.push(source);
    return source;
  }

  decodeAudioData(data: ArrayBuffer) {
    return Promise.resolve({ decoded: new TextDecoder().decode(data) });
  }
}

describe('SoundService', () => {
  const fetch = vi.fn((url: string) =>
    url.includes('absent')
      ? Promise.reject(new Error('offline'))
      : Promise.resolve({
          arrayBuffer: () => Promise.resolve(new TextEncoder().encode(url).buffer),
        }),
  );
  let service: SoundService;

  beforeEach(() => {
    localStorage.clear();
    FakeAudioContext.instances = [];
    fetch.mockClear();
    vi.stubGlobal('AudioContext', FakeAudioContext);
    vi.stubGlobal('fetch', fetch);
    service = TestBed.inject(SoundService);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  async function firstAction(type = 'pointerdown'): Promise<FakeAudioContext> {
    document.dispatchEvent(new Event(type));
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(6));
    // Let the decoding promises settle
    await new Promise((resolve) => setTimeout(resolve));
    return FakeAudioContext.instances[0];
  }

  it('neither loads nor plays anything before the first action (CA-103)', () => {
    service.play('correct');

    expect(FakeAudioContext.instances).toHaveLength(0);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('loads the sounds once, at the first action, played softer', async () => {
    const context = await firstAction('keydown');
    document.dispatchEvent(new Event('pointerdown'));

    expect(FakeAudioContext.instances).toHaveLength(1);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      'sounds/correct.wav',
      'sounds/present.wav',
      'sounds/absent.wav',
      'sounds/refused.wav',
      'sounds/won.wav',
      'sounds/lost.wav',
    ]);
    expect(context.gain.gain.value).toBe(0.4);
  });

  it('plays the sound asked for', async () => {
    const context = await firstAction();

    service.play('present');

    expect(context.sources).toHaveLength(1);
    expect(context.sources[0].buffer).toEqual({ decoded: 'sounds/present.wav' });
    expect(context.sources[0].connect).toHaveBeenCalledWith(context.gain);
    expect(context.sources[0].start).toHaveBeenCalled();
  });

  it('stays silent when the sounds are off', async () => {
    const context = await firstAction();
    TestBed.inject(SettingsService).update({ sound: false });

    service.play('correct');

    expect(context.sources).toHaveLength(0);
  });

  it('stays silent for a sound that could not load', async () => {
    const context = await firstAction();

    service.play('absent');

    expect(context.sources).toHaveLength(0);
  });

  it('wakes the audio up after the app was in the background', async () => {
    const context = await firstAction();
    context.state = 'suspended';

    service.play('refused');

    expect(context.resume).toHaveBeenCalled();
    expect(context.sources).toHaveLength(1);
  });
});
