import { TestBed } from '@angular/core/testing';

import { AppConfigService } from './app-config.service';

describe('AppConfigService', () => {
  afterEach(() => vi.restoreAllMocks());

  it('has empty URLs before the config is loaded', () => {
    const config = TestBed.inject(AppConfigService);

    expect(config.apiUrl).toBe('');
    expect(config.adminUrl).toBe('');
  });

  it('loads the URLs from /config.json', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        new Response(
          JSON.stringify({ apiUrl: 'https://api.test', adminUrl: 'https://admin.test' }),
        ),
      );
    const config = TestBed.inject(AppConfigService);

    await config.load();

    expect(fetch).toHaveBeenCalledWith('/config.json');
    expect(config.apiUrl).toBe('https://api.test');
    expect(config.adminUrl).toBe('https://admin.test');
  });

  it('keeps empty URLs when the network fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    const config = TestBed.inject(AppConfigService);

    await config.load();

    expect(config.apiUrl).toBe('');
    expect(config.adminUrl).toBe('');
  });

  it('keeps empty URLs when the file is missing', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('Not found', { status: 404 }));
    const config = TestBed.inject(AppConfigService);

    await config.load();

    expect(config.apiUrl).toBe('');
    expect(config.adminUrl).toBe('');
  });
});
