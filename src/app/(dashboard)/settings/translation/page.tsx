import { TranslationSettingsView } from "@/components/settings/translation-view";
import { requireAdmin } from "@/lib/auth/session";
import { isEncryptionConfigured } from "@/lib/crypto";
import { listProviders } from "@/lib/translation/providers";

export default async function TranslationSettingsPage() {
  await requireAdmin();
  const providers = await listProviders();

  return (
    <TranslationSettingsView
      providers={providers}
      encryptionConfigured={isEncryptionConfigured()}
    />
  );
}
