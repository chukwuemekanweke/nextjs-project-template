type ReplaceLocation = (destination: string) => void;

/**
 * Starts the authenticated portal with a fresh document request.
 *
 * App Router navigation can reuse a protected-route result prefetched before
 * the sign-in response set its cookies. A full navigation guarantees the
 * proxy sees the new session and replaces the sign-in entry in browser history.
 */
export function replaceAfterAdminSignIn(
  destination: string,
  replace: ReplaceLocation = (href) => window.location.replace(href),
): void {
  replace(destination);
}
