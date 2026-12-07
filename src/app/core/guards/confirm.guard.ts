import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';

import { ConfirmService } from '../services/confirm.service';

/** Back with a confirmation open closes it and stays on the screen (CA-93). */
export const confirmGuard: CanDeactivateFn<unknown> = () => !inject(ConfirmService).dismiss();
