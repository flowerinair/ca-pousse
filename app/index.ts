import { registerRootComponent } from 'expo';
import App from './App';
import { registerServiceWorker } from './src/services/sw';

registerServiceWorker();
registerRootComponent(App);
