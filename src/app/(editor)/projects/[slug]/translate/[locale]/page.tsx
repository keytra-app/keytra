import { TranslationEditor } from "@/components/editor/translation-editor";
import { getEditorData } from "@/lib/editor/queries";

export default async function TranslateLocalePage({
  params,
  searchParams,
}: PageProps<"/projects/[slug]/translate/[locale]">) {
  const [{ slug, locale }, { key, namespace }] = await Promise.all([params, searchParams]);
  const data = await getEditorData(slug, decodeURIComponent(locale));

  // Deep link `?key=<name>`, optionally narrowed by `&namespace=`.
  const linkedKey = data.keys.find(
    (k) => k.key === key && (typeof namespace !== "string" || k.namespace === namespace),
  );

  return (
    <TranslationEditor
      key={`${data.project.id}:${data.locale.id}:${linkedKey?.id ?? ""}`}
      data={data}
      linkedKeyId={linkedKey?.id}
    />
  );
}
