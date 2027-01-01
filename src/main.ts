/**
 * The page's entry point, which starts the sandbox on the document it was
 * loaded into. `src/boot.ts` is what it starts.
 */

import { boot } from './boot.ts'

boot(document)
