/**
 * Writing to the person running the command.
 *
 * Narration goes to stderr: progress, and why a check failed. A caller
 * redirecting stdout then catches only what it asked for, and a hook's
 * explanation cannot land in whatever was reading its output.
 */

/** Tell the person something. Never the program reading stdout. */
export function say(message = ''): void {
  process.stderr.write(`${message}\n`)
}
