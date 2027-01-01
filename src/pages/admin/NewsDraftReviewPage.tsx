import { useEffect, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { useNavigate, useParams } from "react-router-dom";
import ApproveDraftDialog from "../../components/admin/ApproveDraftDialog.tsx";
import { EvidencePanel, SourcesPanel } from "../../components/admin/DraftEvidence.tsx";
import DraftPreview from "../../components/admin/DraftPreview.tsx";
import PublishProgress, { PullLink } from "../../components/admin/PublishProgress.tsx";
import QaReportPanel from "../../components/admin/QaReportPanel.tsx";
import Button from "../../components/admin/ui/Button.tsx";
import ConfirmDialog from "../../components/admin/ui/ConfirmDialog.tsx";
import Field from "../../components/admin/ui/Field.tsx";
import InlineAlert from "../../components/admin/ui/InlineAlert.tsx";
import PageHeader from "../../components/admin/ui/PageHeader.tsx";
import SaveBar from "../../components/admin/ui/SaveBar.tsx";
import StatusBadge from "../../components/admin/ui/StatusBadge.tsx";
import Textarea from "../../components/admin/ui/Textarea.tsx";
import TextInput from "../../components/admin/ui/TextInput.tsx";
import WeeklyBriefEditor from "../../components/admin/WeeklyBriefEditor.tsx";
import { Segmented, SegmentedButton } from "../../components/Segmented.tsx";
import {
  approveNewsDraft,
  checkPublishStatus,
  getNewsDraft,
  rejectNewsDraft,
  reopenNewsDraft,
  updateNewsDraft,
  type NewsDraftRecord,
} from "../../lib/admin/newsDrafts.ts";
import { useOnReturn } from "../../lib/admin/useOnReturn.ts";
import { useUnsavedGuard } from "../../lib/admin/useUnsavedGuard.ts";
import { parseWeeklyBrief } from "../../lib/news/weeklyBrief.ts";
import { useAdminSession } from "./adminSession.ts";

// sv-SE formats as YYYY-MM-DD HH:mm.
const TIME_FORMAT = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Taipei",
  dateStyle: "short",
  timeStyle: "short",
});

interface ActionError {
  title: string;
  message: string;
}

const actionError = (title: string, err: unknown): ActionError => ({
  title,
  message: err instanceof Error ? err.message : String(err),
});

export default function NewsDraftReviewPage() {
  const id = useParams().id!;
  const { token } = useAdminSession();
  const navigate = useNavigate();

  const [detail, setDetail] = useState<NewsDraftRecord | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [contentMd, setContentMd] = useState("");
  const [previewing, setPreviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);

  const [busy, setBusy] = useState<"approve" | "reject" | "reopen" | null>(null);
  // State only disables the button on the next render; this stops a second click before that.
  const approving = useRef(false);
  const approveButton = useRef<HTMLButtonElement>(null);
  const [confirmingApproval, setConfirmingApproval] = useState(false);
  const [prUrl, setPrUrl] = useState<string | null>(null);
  const [error, setError] = useState<ActionError | null>(null);
  const [confirmingReject, setConfirmingReject] = useState(false);

  const [checking, setChecking] = useState(false);
  const [checkedAt, setCheckedAt] = useState<number | null>(null);
  const checkButton = useRef<HTMLButtonElement>(null);
  const noticeArea = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let current = true;
    getNewsDraft(token, id).then(
      (record) => {
        if (!current) return;
        setDetail(record);
        setTitle(record.title);
        setContentMd(record.content_md);
      },
      (err) => current && setLoadError(err instanceof Error ? err.message : String(err)),
    );
    return () => {
      current = false;
    };
    // Not keyed on token: loading again after a re-login would overwrite unsaved edits.
  }, [id]);

  const editable = detail?.status === "draft";
  const dirty = editable && (title !== detail.title || contentMd !== detail.content_md);
  const allowLeaving = useUnsavedGuard(dirty);

  const edit = (nextTitle: string, nextContent: string) => {
    setTitle(nextTitle);
    setContentMd(nextContent);
    setSaveFailed(false);
  };

  /** Resolves to whether the edits are stored, so that approving can save first. */
  const saveEdits = async (): Promise<boolean> => {
    setSaving(true);
    setSaveFailed(false);
    setError(null);
    try {
      await updateNewsDraft(token, id, { title, content_md: contentMd });
      // Not the response: it has no paper_intelligence, and the text may have been edited meanwhile.
      setDetail((current) => current && { ...current, title, content_md: contentMd });
      setSavedAt(Date.now());
      return true;
    } catch (err) {
      setSaveFailed(true);
      setError(actionError("無法儲存", err));
      return false;
    } finally {
      setSaving(false);
    }
  };

  /** Approving publishes what is stored, so unsaved edits are saved before asking. */
  const askToApprove = async () => {
    if (approving.current) return;
    if (dirty) {
      approving.current = true;
      setBusy("approve");
      const saved = await saveEdits();
      approving.current = false;
      flushSync(() => setBusy(null));
      // The button lost the focus while it was disabled. The dialog returns the focus to where it was.
      if (document.activeElement === document.body) approveButton.current?.focus();
      if (!saved) return;
    }
    setConfirmingApproval(true);
  };

  const handleApprove = async () => {
    setConfirmingApproval(false);
    if (approving.current) return;
    approving.current = true;
    setBusy("approve");
    setError(null);
    setPrUrl(null);
    try {
      const result = await approveNewsDraft(token, id);
      setPrUrl(result.prUrl);
    } catch (err) {
      setError(actionError("無法核准", err));
      approving.current = false;
      setBusy(null);
      return;
    }
    try {
      setDetail(await getNewsDraft(token, id));
    } catch (err) {
      setError(actionError("已核准，但無法重新載入草稿", err));
    } finally {
      approving.current = false;
      setBusy(null);
    }
  };

  const handleReject = async () => {
    setConfirmingReject(false);
    setBusy("reject");
    setError(null);
    try {
      await rejectNewsDraft(token, id);
      allowLeaving();
      navigate("/admin/news-drafts");
    } catch (err) {
      setError(actionError("無法退回", err));
    } finally {
      setBusy(null);
    }
  };

  const handleReopen = async () => {
    setBusy("reopen");
    setError(null);
    try {
      const { status, reviewed_by, reviewed_at } = await reopenNewsDraft(token, id);
      setDetail((current) => current && { ...current, status, reviewed_by, reviewed_at });
    } catch (err) {
      setError(actionError("無法重新開啟", err));
    } finally {
      setBusy(null);
    }
  };

  const checkStatus = async () => {
    if (checking) return;
    const fromButton = document.activeElement === checkButton.current;
    setChecking(true);
    setError(null);
    let showResult: () => void;
    try {
      const result = await checkPublishStatus(token, id);
      showResult = () => {
        setDetail((current) => current && { ...current, ...result });
        setPrUrl(null);
        setCheckedAt(Date.now());
      };
    } catch (err) {
      showResult = () => setError(actionError("無法檢查發布狀態", err));
    }
    flushSync(() => {
      showResult();
      setChecking(false);
    });
    // The button was disabled meanwhile, and is gone once the draft has moved on.
    if (fromButton) (checkButton.current ?? noticeArea.current)?.focus();
  };
  useOnReturn(() => {
    if (detail?.status === "approved") void checkStatus();
  });

  const weeklyBrief = parseWeeklyBrief(contentMd, { forEditing: true });
  // prUrl: the PR exists even if reloading the draft afterwards failed.
  const locked = busy !== null || prUrl !== null;
  // Anything typed while approving would be missing from what is published.
  const readOnly = !editable || locked;

  const notices = (
    <div ref={noticeArea} tabIndex={-1} className="space-y-4 outline-none">
      {error && <InlineAlert title={error.title}>{error.message}</InlineAlert>}
      {/* Approved, but the draft could not be reloaded or its backend cannot track the pull request. */}
      {prUrl && detail?.status !== "approved" ? (
        <InlineAlert tone="info" title="已核准">
          已開啟 <PullLink url={prUrl} />，合併後才會出現在網站上。
        </InlineAlert>
      ) : (
        detail && (
          <PublishProgress
            ref={checkButton}
            draft={detail}
            checking={checking}
            checkedAt={checkedAt}
            onCheck={() => void checkStatus()}
          />
        )
      )}
      {detail?.status === "rejected" && (
        <Button variant="secondary" className="bg-background" busy={busy === "reopen"} onClick={() => void handleReopen()}>
          重新開啟
        </Button>
      )}
    </div>
  );

  return (
    <>
      <PageHeader
        title="審核新聞草稿"
        description={
          detail && (
            <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="font-mono">{detail.week_label}</span>
              <StatusBadge status={detail.status} label={detail.status === "draft" ? "待審" : undefined} />
              {detail.reviewed_at && (
                <span>
                  {detail.reviewed_by && `${detail.reviewed_by} `}審核於{" "}
                  <time dateTime={detail.reviewed_at}>{TIME_FORMAT.format(new Date(detail.reviewed_at))}</time>
                </span>
              )}
            </span>
          )
        }
        back={{ to: "/admin/news-drafts", label: "返回新聞草稿列表" }}
      />

      {loadError && (
        <div className="mt-8 max-w-prose">
          <InlineAlert title="無法開啟這份草稿">{loadError}</InlineAlert>
        </div>
      )}
      {!detail && !loadError && (
        <p role="status" className="mt-8 text-small text-text-secondary">
          載入中…
        </p>
      )}

      {detail && (
        <form
          noValidate
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            if (editable && !saving && !locked) void saveEdits();
          }}
          className="mt-8"
        >
          {/* The scroll margin keeps a focused field clear of the save bar. */}
          <div className="space-y-12 pb-12 [&_*]:scroll-mb-32">
            <QaReportPanel report={detail.qa_report} />

            <div className="grid gap-12 xl:grid-cols-[minmax(0,1fr)_288px] xl:items-start xl:gap-8">
              <section aria-labelledby="editor-heading" className="min-w-0">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
                  <h2 id="editor-heading" className="text-h4 text-text-primary">
                    內容
                  </h2>
                  <div role="group" aria-label="內容的顯示方式">
                    <Segmented>
                      <SegmentedButton active={!previewing} onClick={() => setPreviewing(false)}>
                        編輯
                      </SegmentedButton>
                      <SegmentedButton active={previewing} onClick={() => setPreviewing(true)}>
                        預覽
                      </SegmentedButton>
                    </Segmented>
                  </div>
                </div>
                {/* Hidden rather than removed: the fields keep their undo history and chosen language. */}
                <div hidden={previewing}>
                  {weeklyBrief ? (
                    <WeeklyBriefEditor
                      brief={weeklyBrief}
                      disabled={readOnly}
                      onChange={(serialized, primaryTitle) => edit(primaryTitle, serialized)}
                    />
                  ) : (
                    <div className="space-y-6">
                      <Field label="標題">
                        <TextInput
                          value={title}
                          disabled={readOnly}
                          onChange={(event) => edit(event.target.value, contentMd)}
                        />
                      </Field>
                      <Field label="內文（Markdown）">
                        <Textarea
                          rows={16}
                          value={contentMd}
                          disabled={readOnly}
                          onChange={(event) => edit(title, event.target.value)}
                          className="font-mono"
                        />
                      </Field>
                    </div>
                  )}
                </div>
                {previewing && <DraftPreview token={token} id={id} title={title} contentMd={contentMd} />}
              </section>

              <div className="min-w-0 border-b border-border">
                <EvidencePanel paper={detail.paper_intelligence} />
                <SourcesPanel sources={detail.sources} />
              </div>
            </div>
          </div>

          {editable ? (
            <SaveBar
              saving={saving}
              failed={saveFailed}
              dirty={dirty}
              savedAt={savedAt}
              disabled={locked}
              actions={
                <>
                  <Button variant="secondary" onClick={() => setConfirmingReject(true)} disabled={locked || saving}>
                    退回
                  </Button>
                  <Button
                    ref={approveButton}
                    onClick={() => void askToApprove()}
                    busy={busy === "approve"}
                    disabled={locked || saving}
                  >
                    核准並發布
                  </Button>
                </>
              }
            >
              {notices}
            </SaveBar>
          ) : (
            <div className="sticky bottom-4 z-10">{notices}</div>
          )}
        </form>
      )}

      {detail && confirmingApproval && (
        <ApproveDraftDialog
          draft={detail}
          brief={weeklyBrief}
          onConfirm={() => void handleApprove()}
          onCancel={() => setConfirmingApproval(false)}
        />
      )}
      {confirmingReject && (
        <ConfirmDialog
          title="退回本週草稿？"
          description={`退回後，這份草稿不會發布。${dirty ? "未儲存的變更也會遺失。" : ""}`}
          confirmLabel="退回"
          destructive
          onConfirm={() => void handleReject()}
          onCancel={() => setConfirmingReject(false)}
        />
      )}
    </>
  );
}
