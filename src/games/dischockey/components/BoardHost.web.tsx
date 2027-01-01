import { lazySkia } from '@rific/skia'

// Loads the board only once CanvasKit is ready (see lazySkia).
export default lazySkia(() => import('./Board'))
