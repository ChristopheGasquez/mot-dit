import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { SwUpdate, VersionEvent } from '@angular/service-worker';
import { Subject } from 'rxjs';

import { GameService } from './game.service';
import { UpdateService } from './update.service';

describe('UpdateService', () => {
  const versionUpdates = new Subject<VersionEvent>();
  const pause = vi.fn();
  const reload = vi.fn();
  let service: UpdateService;

  beforeEach(() => {
    pause.mockReset();
    reload.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: SwUpdate, useValue: { versionUpdates } },
        { provide: GameService, useValue: { pause } },
        { provide: DOCUMENT, useValue: { location: { reload } } },
      ],
    });
    service = TestBed.inject(UpdateService);
  });

  const version = { hash: 'abc' };

  it('offers nothing at first', () => {
    expect(service.available()).toBe(false);
  });

  it('offers nothing while a version is only found, or none', () => {
    versionUpdates.next({ type: 'VERSION_DETECTED', version });
    versionUpdates.next({ type: 'NO_NEW_VERSION_DETECTED', version });
    versionUpdates.next({ type: 'VERSION_INSTALLATION_FAILED', version, error: 'x' });

    expect(service.available()).toBe(false);
  });

  it('offers a version once downloaded (CA-125)', () => {
    versionUpdates.next({
      type: 'VERSION_READY',
      currentVersion: version,
      latestVersion: { hash: 'def' },
    });

    expect(service.available()).toBe(true);
  });

  it('saves the game being played, clock included, before reloading (CA-126)', () => {
    service.reload();

    expect(pause).toHaveBeenCalled();
    expect(reload).toHaveBeenCalled();
    expect(pause.mock.invocationCallOrder[0]).toBeLessThan(reload.mock.invocationCallOrder[0]);
  });
});
