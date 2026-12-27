import { GitHubSettings } from "../GitHubSettings";
import { GitIdentitySettings } from "../GitIdentitySettings";

/** The GitHub account and the name on commits. */
export function GitHubPage() {
  return (
    <>
      <GitHubSettings />
      <GitIdentitySettings />
    </>
  );
}
