import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { call, keys, useGitIdentity } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { toast } from "@/stores/toast";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { ErrorBanner } from "@/components/ui/misc";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { Group } from "./layout";
import { t } from "@/i18n";

const m = t.settings.gitIdentity;

/** Name and e-mail in the commits of this computer (global git configuration). */
export function GitIdentitySettings() {
  const qc = useQueryClient();
  const identity = useGitIdentity();
  const [draft, setDraft] = useState<{ name?: string; email?: string }>({});
  const [saving, setSaving] = useState(false);
  const stored = { name: identity.data?.name ?? "", email: identity.data?.email ?? "" };
  const name = draft.name ?? stored.name;
  const email = draft.email ?? stored.email;
  const changed = name.trim() !== stored.name || email.trim() !== stored.email;
  const canSave = changed && !!name.trim() && !!email.trim();

  const save = async () => {
    if (!canSave || saving) return;
    setSaving(true);
    try {
      qc.setQueryData(keys.gitIdentity, await call("git.setIdentity", { name: name.trim(), email: email.trim() }));
      setDraft({});
      toast.saved();
    } catch (e) {
      toast.error(m.notSaved, errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Group title={m.title} description={m.description}>
      {identity.isError ? (
        <div className="p-4">
          <ErrorBanner>{errorMessage(identity.error)}</ErrorBanner>
        </div>
      ) : (
        <form
          className="flex flex-wrap items-end gap-3 px-4 py-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          {identity.isLoading ? (
            <SkeletonRegion label={m.loading} className="grid min-w-0 flex-1 grid-cols-2 gap-3">
              {[0, 1].map((i) => (
                <div key={i} className="flex flex-col gap-1.5">
                  <Skeleton className="h-3 w-16" />
                  <Skeleton className="h-8 w-full" />
                </div>
              ))}
            </SkeletonRegion>
          ) : (
            <div className="grid min-w-0 flex-1 grid-cols-2 gap-3">
              <Field label={m.name}>
                <Input value={name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} placeholder={m.namePlaceholder} />
              </Field>
              <Field label={m.email}>
                <Input value={email} onChange={(e) => setDraft((d) => ({ ...d, email: e.target.value }))} placeholder={m.emailPlaceholder} type="email" />
              </Field>
            </div>
          )}
          <Button type="submit" variant="primary" disabled={!canSave} loading={saving}>
            {m.save}
          </Button>
        </form>
      )}
    </Group>
  );
}
