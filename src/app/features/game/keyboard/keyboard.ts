import { Component, computed, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

export type KeyboardLayout = 'azerty' | 'qwerty';

const ROWS: Record<KeyboardLayout, string[]> = {
  azerty: ['AZERTYUIOP', 'QSDFGHJKLM', 'WXCVBN'],
  qwerty: ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'],
};

@Component({
  imports: [TranslocoPipe],
  selector: 'app-keyboard',
  styleUrl: './keyboard.scss',
  templateUrl: './keyboard.html',
})
export class Keyboard {
  readonly layout = input.required<KeyboardLayout>();
  readonly letter = output<string>();
  readonly delete = output();
  readonly enter = output();

  protected readonly rows = computed(() => ROWS[this.layout()].map((row) => [...row]));
}
