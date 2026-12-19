import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

/** Application entry point — bootstraps the root App component with the shared config. */
bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));
