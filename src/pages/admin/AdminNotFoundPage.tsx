import PageHeader from "../../components/admin/ui/PageHeader.tsx";
import { OVERVIEW } from "../../lib/admin/routes.ts";

export default function AdminNotFoundPage() {
  return (
    <PageHeader
      title="找不到這個後台頁面"
      description="網址可能有誤，請從導覽選擇其他畫面。"
      back={{ to: OVERVIEW.to, label: "返回總覽" }}
    />
  );
}
