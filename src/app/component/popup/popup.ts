import {
  Component,
  ElementRef,
  HostBinding,
  HostListener,
  Input,
  OnDestroy,
  OnInit,
} from '@angular/core';
import {
  dampAcceleration,
  integrateInertiaVelocity,
  isMotionStopped,
  PopupKinematics,
  resetAxisMotion,
  resetMotion,
  scaleMotion,
  updateMotionFromDrag,
  Vector2,
} from './popup-physics';

@Component({
  selector: 'app-popup',
  imports: [],
  templateUrl: './popup.html',
  styleUrl: './popup.css',
})
export class Popup {
  // Donnees affichees dans la popup (personnalisables depuis le parent).
  @Input() userName = 'Jean Dupont';
  @Input() message = 'Bonjour, votre commande est confirmee.';
  @Input() date = new Date();
  @Input() initialPosition: Vector2 = { x: 0, y: 0 };
  @Input() initialVelocity: Vector2 = { x: 0, y: 0 };
  @Input() initialAcceleration: Vector2 = { x: 0, y: 0 };

  @HostBinding('style.transform')
  get hostTransform(): string {
    // Applique la position courante de la popup via une transformation CSS fluide.
    return `translate3d(${this.popupState.position.x}px, ${this.popupState.position.y}px, 0)`;
  }

  @HostBinding('style.cursor')
  get cursor(): string {
    // Change le curseur pour indiquer visuellement l'etat de drag.
    return this.isDragging ? 'grabbing' : 'grab';
  }

  @HostBinding('style.willChange') readonly willChange = 'transform';
  @HostBinding('style.touchAction') readonly touchAction = 'none';

  // Etat physique courant de la popup (position, vitesse, acceleration).
  readonly popupState: PopupKinematics = {
    position: { x: 0, y: 0 },
    velocity: { x: 0, y: 0 },
    acceleration: { x: 0, y: 0 },
  };

  private isDragging = false;
  private lastPointerPosition: Vector2 = { x: 0, y: 0 };
  private lastPointerTime = 0;
  private inertiaAnimationId: number | null = null;
  private lastAnimationTime = 0;

  private readonly velocityStopThreshold = 8;
  private readonly accelerationStopThreshold = 8;
  private readonly friction = 9;
  private readonly accelerationDamping = 0.72;
  private readonly inertiaLaunchFactor = 0.4;

  constructor(private readonly elementRef: ElementRef<HTMLElement>) {}

  ngOnInit(): void {
    // Initialise l'etat physique a partir des valeurs d'entree avant l'affichage.
    this.popupState.position = { ...this.initialPosition };
    this.popupState.velocity = { ...this.initialVelocity };
    this.popupState.acceleration = { ...this.initialAcceleration };
    // Evite que la popup demarre en dehors du conteneur visible.
    this.clampPositionToContainer();
  }

  ngOnDestroy(): void {
    // Nettoie l'animation pour eviter toute fuite memoire quand le composant est detruit.
    this.stopInertiaAnimation();
  }

  get formattedDate(): string {
    // Formate la date pour l'affichage (jour/mois/annee).
    const day = String(this.date.getDate()).padStart(2, '0');
    const month = String(this.date.getMonth() + 1).padStart(2, '0');
    const year = this.date.getFullYear();

    return `${day}/${month}/${year}`;
  }

  onPointerDown(event: PointerEvent): void {
    if (event.button !== 0) {
      return;
    }

    // Debut du drag: on annule l'inertie en cours et on repart avec un mouvement propre.
    this.isDragging = true;
    this.stopInertiaAnimation();
    resetMotion(this.popupState);

    this.lastPointerPosition = { x: event.clientX, y: event.clientY };
    this.lastPointerTime = performance.now();

    const target = event.currentTarget as HTMLElement | null;
    target?.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  @HostListener('window:pointermove', ['$event'])
  onPointerMove(event: PointerEvent): void {
    if (!this.isDragging) {
      return;
    }

    // Pendant le drag: calcule le deplacement, met a jour la physique, puis applique les limites.
    const pointerDelta = this.getPointerDelta(event);
    updateMotionFromDrag(
      this.popupState,
      pointerDelta.deltaX,
      pointerDelta.deltaY,
      pointerDelta.elapsedSeconds,
    );
    this.applyBoundedPositionDelta(pointerDelta.deltaX, pointerDelta.deltaY);

    this.lastPointerPosition = { x: event.clientX, y: event.clientY };
    this.lastPointerTime = pointerDelta.now;
  }

  @HostListener('window:pointerup', ['$event'])
  onPointerUp(event: PointerEvent): void {
    if (!this.isDragging) {
      return;
    }

    this.isDragging = false;

    if (this.elementRef.nativeElement.hasPointerCapture(event.pointerId)) {
      this.elementRef.nativeElement.releasePointerCapture(event.pointerId);
    }

    // Fin du drag: on garde une partie de la vitesse pour lancer l'inertie.
    scaleMotion(this.popupState, this.inertiaLaunchFactor);

    this.startInertiaAnimation();
  }

  @HostListener('window:pointercancel')
  onPointerCancel(): void {
    if (!this.isDragging) {
      return;
    }

    // Si le systeme annule le drag (ex: perte de focus), on termine proprement.
    this.isDragging = false;
    this.startInertiaAnimation();
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    // Re-verifie les limites apres un redimensionnement de la fenetre.
    this.clampPositionToContainer();
  }

  private startInertiaAnimation(): void {
    this.stopInertiaAnimation();
    this.lastAnimationTime = performance.now();

    // Continue le mouvement apres le drag avec friction + attenuation progressive.
    const step = (time: number): void => {
      const elapsedSeconds = Math.max((time - this.lastAnimationTime) / 1000, 0.001);
      this.lastAnimationTime = time;

      integrateInertiaVelocity(this.popupState, elapsedSeconds, this.friction);
      this.applyBoundedPositionDelta(
        this.popupState.velocity.x * elapsedSeconds,
        this.popupState.velocity.y * elapsedSeconds,
      );
      dampAcceleration(this.popupState, this.accelerationDamping);

      if (
        isMotionStopped(
          this.popupState,
          this.velocityStopThreshold,
          this.accelerationStopThreshold,
        )
      ) {
        // Quand la vitesse est tres faible, on stoppe proprement l'animation.
        resetMotion(this.popupState);
        this.stopInertiaAnimation();
        return;
      }

      this.inertiaAnimationId = requestAnimationFrame(step);
    };

    this.inertiaAnimationId = requestAnimationFrame(step);
  }

  private stopInertiaAnimation(): void {
    if (this.inertiaAnimationId === null) {
      return;
    }

    // Arrete la boucle requestAnimationFrame en cours.
    cancelAnimationFrame(this.inertiaAnimationId);
    this.inertiaAnimationId = null;
  }

  private clampPositionToContainer(): void {
    // Repositionne la popup dans les bornes si elle est sortie du conteneur.
    const correction = this.getClampedDelta(0, 0, true);
    this.popupState.position.x += correction.x;
    this.popupState.position.y += correction.y;
  }

  private getPointerDelta(event: PointerEvent): {
    deltaX: number;
    deltaY: number;
    elapsedSeconds: number;
    now: number;
  } {
    // Calcule le deplacement du pointeur depuis le dernier evenement.
    const now = performance.now();
    const elapsedSeconds = Math.max((now - this.lastPointerTime) / 1000, 0.001);

    return {
      deltaX: event.clientX - this.lastPointerPosition.x,
      deltaY: event.clientY - this.lastPointerPosition.y,
      elapsedSeconds,
      now,
    };
  }

  // Applique le deplacement en gardant la popup dans les limites du conteneur parent.
  private applyBoundedPositionDelta(proposedDeltaX: number, proposedDeltaY: number): void {
    const clampedDelta = this.getClampedDelta(proposedDeltaX, proposedDeltaY);
    this.popupState.position.x += clampedDelta.x;
    this.popupState.position.y += clampedDelta.y;

    if (clampedDelta.x !== proposedDeltaX) {
      resetAxisMotion(this.popupState, 'x');
    }

    if (clampedDelta.y !== proposedDeltaY) {
      resetAxisMotion(this.popupState, 'y');
    }
  }

  private getClampedDelta(
    proposedDeltaX: number,
    proposedDeltaY: number,
    forceClamp = false,
  ): Vector2 {
    // Transforme le deplacement demande en deplacement autorise selon les limites du conteneur.
    const popupRect = this.elementRef.nativeElement.getBoundingClientRect();
    const containerRect = this.getContainerRect();

    const minDeltaX = containerRect.left - popupRect.left;
    const maxDeltaX = containerRect.right - popupRect.right;
    const minDeltaY = containerRect.top - popupRect.top;
    const maxDeltaY = containerRect.bottom - popupRect.bottom;

    if (forceClamp) {
      return {
        x: this.clamp(0, minDeltaX, maxDeltaX),
        y: this.clamp(0, minDeltaY, maxDeltaY),
      };
    }

    return {
      x: this.clamp(proposedDeltaX, minDeltaX, maxDeltaX),
      y: this.clamp(proposedDeltaY, minDeltaY, maxDeltaY),
    };
  }

  private getContainerRect(): DOMRect {
    // Utilise le parent comme zone de deplacement; sinon, fallback sur la fenetre.
    const parentRect = this.elementRef.nativeElement.parentElement?.getBoundingClientRect();
    if (parentRect) {
      return parentRect;
    }

    return new DOMRect(0, 0, window.innerWidth, window.innerHeight);
  }

  private clamp(value: number, min: number, max: number): number {
    // Force une valeur a rester entre min et max.
    return Math.min(Math.max(value, min), max);
  }
}
