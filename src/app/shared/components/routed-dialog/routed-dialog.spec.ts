import { Dialog } from '@angular/cdk/dialog';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, RouterOutlet } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Subject } from 'rxjs';

import { RoutedDialog } from './routed-dialog';

@Component({ template: 'dialog content' })
class Content {}

@Component({ imports: [RouterOutlet], template: '<router-outlet />' })
class Parent {}

describe('RoutedDialog', () => {
  const closed = new Subject<void>();
  const ref = { closed, close: vi.fn() };
  const open = vi.fn();

  async function navigate(url: string) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: '',
            component: Parent,
            children: [
              {
                path: ':id/edit',
                component: RoutedDialog,
                data: {
                  dialog: () => Promise.resolve(Content),
                  config: { ariaLabelledBy: 'title' },
                },
              },
            ],
          },
          { path: 'elsewhere', component: Parent },
        ]),
        { provide: Dialog, useValue: { open } },
      ],
    });
    open.mockReturnValue(ref);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
    return { harness, router: TestBed.inject(Router) };
  }

  afterEach(() => vi.resetAllMocks());

  it('opens the dialog of the route with its config', async () => {
    await navigate('/p1/edit');

    expect(open).toHaveBeenCalledWith(
      Content,
      expect.objectContaining({ ariaLabelledBy: 'title', injector: expect.anything() }),
    );
  });

  it('goes back to the parent route when the dialog closes', async () => {
    const { router } = await navigate('/p1/edit?events=true');

    closed.next();

    await vi.waitFor(() => expect(router.url).toBe('/'));
  });

  it('closes the dialog when the route is left', async () => {
    const { harness, router } = await navigate('/p1/edit');

    await harness.navigateByUrl('/elsewhere');
    closed.next();
    await harness.fixture.whenStable();

    expect(ref.close).toHaveBeenCalled();
    expect(router.url).toBe('/elsewhere');
  });
});
