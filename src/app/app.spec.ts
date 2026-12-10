import { ApplicationInitStatus, Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationCancel, provideRouter, Router } from '@angular/router';
import { SwUpdate } from '@angular/service-worker';
import { filter } from 'rxjs/operators';

import { App } from './app';
import { AttachService } from './core/services/attach.service';
import { AuthService } from './core/services/auth.service';
import { ToastService } from './core/services/toast.service';
import { appConfig } from './app.config';

@Component({ template: '' })
class Page {}

describe('App', () => {
  beforeEach(async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ apiUrl: 'https://api.test', adminUrl: 'https://admin.test' })),
    );
    await TestBed.configureTestingModule({
      imports: [App],
      providers: appConfig.providers,
    }).compileComponents();
  });

  afterEach(() => vi.restoreAllMocks());

  it('renders the router outlet', () => {
    const fixture = TestBed.createComponent(App);

    expect((fixture.nativeElement as HTMLElement).querySelector('router-outlet')).toBeTruthy();
  });

  it('tells an account without access, once, on any screen (CA-135)', () => {
    const show = vi.spyOn(TestBed.inject(ToastService), 'show');
    TestBed.createComponent(App);
    TestBed.tick();
    expect(show).not.toHaveBeenCalled();

    TestBed.inject(AuthService).accessDenied.set(true);
    TestBed.tick();
    TestBed.tick();

    expect(show.mock.calls).toEqual([['account.accessDenied']]);
  });

  it('offers to attach the guest games at each new sign-in (CA-73)', () => {
    const offer = vi
      .spyOn(TestBed.inject(AttachService), 'offer')
      .mockImplementation(() => undefined);
    const auth = TestBed.inject(AuthService);
    TestBed.createComponent(App);
    TestBed.tick();
    expect(offer).not.toHaveBeenCalled();

    for (let signIn = 0; signIn < 2; signIn++) {
      auth.signedInAnew.set(true);
      TestBed.tick();
    }

    expect(offer).toHaveBeenCalledTimes(2);
    expect(auth.signedInAnew()).toBe(false);
  });

  it('leaves the service worker off outside production builds', () => {
    expect(TestBed.inject(SwUpdate).isEnabled).toBe(false);
  });

  it('sets the page language from the browser', () => {
    TestBed.createComponent(App);
    // jsdom reports en-US
    expect(document.documentElement.lang).toBe('en');
  });
});

describe('App startup', () => {
  afterEach(() => vi.restoreAllMocks());

  it('checks the session once the config is loaded, without waiting for the answer', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation((input) =>
      String(input).endsWith('/auth/me')
        ? new Promise<Response>(() => undefined) // the API never answers
        : Promise.resolve(
            new Response(
              JSON.stringify({ apiUrl: 'https://api.test', adminUrl: 'https://admin.test' }),
            ),
          ),
    );
    TestBed.configureTestingModule({ providers: appConfig.providers });

    await TestBed.inject(ApplicationInitStatus).donePromise;

    expect(fetch).toHaveBeenCalledWith('https://api.test/auth/me', expect.anything());
  });
});

describe('App startup screen', () => {
  let loader: HTMLElement;

  function start(): Router {
    loader = document.createElement('div');
    loader.className = 'app-loader';
    document.body.append(loader);
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([
          { path: 'page', component: Page },
          { path: 'denied', canActivate: [() => false], component: Page },
          {
            path: 'redirect',
            canActivate: [() => inject(Router).parseUrl('/page')],
            component: Page,
          },
        ]),
      ],
    });
    TestBed.createComponent(App);
    return TestBed.inject(Router);
  }

  afterEach(() => loader.remove());

  it('goes once the first page shows', async () => {
    await start().navigateByUrl('/page');

    expect(loader.isConnected).toBe(false);
  });

  it('goes when the first navigation is refused', async () => {
    await start().navigateByUrl('/denied');

    expect(loader.isConnected).toBe(false);
  });

  it('stays during a redirect, until the page it leads to', async () => {
    const router = start();
    const atRedirect: boolean[] = [];
    router.events
      .pipe(filter((event) => event instanceof NavigationCancel))
      .subscribe(() => atRedirect.push(loader.isConnected));

    await router.navigateByUrl('/redirect');

    expect(atRedirect).toEqual([true]);
    expect(router.url).toBe('/page');
    expect(loader.isConnected).toBe(false);
  });
});

describe('App page change (CA-109)', () => {
  @Component({
    selector: 'app-first',
    template: '<button>first</button>',
    host: { tabindex: '-1' },
  })
  class First {}

  @Component({
    selector: 'app-second',
    template: '<button>second</button>',
    host: { tabindex: '-1' },
  })
  class Second {}

  it('focuses the new page, not the first one at startup', async () => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([
          { path: 'first', component: First },
          { path: 'second', component: Second },
        ]),
      ],
    });
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/first');
    await fixture.whenStable();
    expect(document.activeElement).toBe(document.body);
    (fixture.nativeElement as HTMLElement).querySelector('button')?.focus();
    expect(document.activeElement?.textContent).toBe('first');

    await router.navigateByUrl('/second');

    expect(document.activeElement?.tagName).toBe('APP-SECOND');
  });
});
