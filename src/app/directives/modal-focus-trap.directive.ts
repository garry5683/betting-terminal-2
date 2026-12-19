import { AfterViewInit, Directive, ElementRef, HostListener, inject } from '@angular/core';

/**
 * CSS selector that matches all standard keyboard-focusable elements,
 * excluding those that are disabled or explicitly removed from the tab order.
 */
const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Traps keyboard focus within the host element for the lifetime of the element.
 * Apply to any modal panel to prevent Tab/Shift+Tab from escaping the overlay.
 *
 * On mount it auto-focuses the first focusable child so keyboard users do not
 * need to manually navigate into the modal.
 */
@Directive({
  selector: '[appModalFocusTrap]',
  standalone: true,
})
export class ModalFocusTrapDirective implements AfterViewInit {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  ngAfterViewInit(): void {
    // Defer by one tick so the DOM is fully rendered before querying focusables
    setTimeout(() => {
      const container = this.host.nativeElement;
      const active = document.activeElement as HTMLElement | null;
      if (!active || !container.contains(active)) {
        const focusables = this.getFocusableElements();
        focusables[0]?.focus();
      }
    }, 0);
  }

  @HostListener('keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if (event.key !== 'Tab') return;

    const focusables = this.getFocusableElements();
    if (focusables.length === 0) return;

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement as HTMLElement | null;

    if (event.shiftKey) {
      // Shift+Tab at the first element wraps around to the last
      if (active === first || !this.host.nativeElement.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else {
      // Tab at the last element wraps around to the first
      if (active === last || !this.host.nativeElement.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  /** Queries the host element for all currently focusable children in DOM order. */
  private getFocusableElements(): HTMLElement[] {
    return Array.from(
      this.host.nativeElement.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
    );
  }
}
