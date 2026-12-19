import { ChangeDetectionStrategy, Component, output } from '@angular/core';
import { ModalFocusTrapDirective } from '../../directives/modal-focus-trap.directive';

/**
 * Full-screen reference overlay opened with F1.
 * Shows all keyboard shortcuts, market rules, and test client credentials
 * so a cashier can look up anything without leaving the terminal screen.
 */
@Component({
  selector: 'app-help-modal',
  standalone: true,
  imports: [ModalFocusTrapDirective],
  templateUrl: './help-modal.component.html',
  styleUrl: './help-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HelpModalComponent {
  /** Emitted when the user closes the overlay (Esc, backdrop click, or Close button). */
  readonly close = output<void>();
}
