import { createLoader } from './loading/loader';

// The loading screen is on its own, so it shows at once while the large rest still arrives.
const loader = createLoader(document.body);
void import('./main').then(({ start }) => start(loader));
