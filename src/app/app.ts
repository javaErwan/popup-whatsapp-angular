import { Component } from '@angular/core';
import { Popup } from './component/popup/popup';

@Component({
  selector: 'app-root',
  imports: [Popup],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  readonly userName = 'Mohamed Ali';
  readonly message = 'Bonjour, voici un message dans un style WhatsApp.';
  readonly currentDate = new Date();
  readonly popupInitialPosition = { x: 0, y: 0 };
  readonly popupInitialVelocity = { x: 120, y: 40 };
  readonly popupInitialAcceleration = { x: 0, y: 0 };
}
