"use client";

import { useCallback, useEffect, useState } from "react";
import {
  formatApiError,
  formatRupiah,
  formatShortIndonesianDate,
  pembelianApi,
} from "@/lib/api";

const MATCH_STATUS_LABELS = {
  matched: "Cocok",
  auto_create: "Bahan baru otomatis",
  needs_review: "Perlu review",
};

const DRAFT_STATUS_LABELS = {
  draft: "Menunggu review",
  confirmed: "Terkonfirmasi",
  cancelled: "Dibatalkan",
  expired: "Kedaluwarsa",
};

function toEditableItems(items = []) {
  return items.map((item) => ({
    item_id: item.item_id,
    bahan_baku_id: item.bahan_baku_id || null,
    nama_bahan: item.nama_bahan || item.nama_bahan_input || "",
    jumlah: String(item.jumlah ?? ""),
    satuan_id: item.satuan_id || null,
    satuan: item.satuan_input || item.satuan || "",
    harga_satuan: String(item.harga_satuan ?? 0),
    subtotal: Number(item.subtotal ?? 0),
    match_status: item.match_status || "needs_review",
    unit_matched: Boolean(item.unit_matched),
  }));
}

export default function DraftPembelianSection({ onConfirmed }) {
  const [drafts, setDrafts] = useState([]);
  const [draftsLoading, setDraftsLoading] = useState(true);
  const [draftsError, setDraftsError] = useState("");
  const [statusFilter, setStatusFilter] = useState("draft");
  const [sourceFilter, setSourceFilter] = useState("all");

  const [selectedDraft, setSelectedDraft] = useState(null);
  const [editItems, setEditItems] = useState([]);
  const [editPemasok, setEditPemasok] = useState("");
  const [editTanggal, setEditTanggal] = useState("");
  const [confirmChecked, setConfirmChecked] = useState(false);

  const [masterOptions, setMasterOptions] = useState([]);
  const [resolveOpenItemId, setResolveOpenItemId] = useState("");
  const [resolveMode, setResolveMode] = useState("link_master");
  const [resolveBahanId, setResolveBahanId] = useState("");
  const [resolveNewName, setResolveNewName] = useState("");
  const [resolveNewUnit, setResolveNewUnit] = useState("gram");
  const [resolveSaveAlias, setResolveSaveAlias] = useState(true);

  const [textInput, setTextInput] = useState("");
  const [voiceFile, setVoiceFile] = useState(null);
  const [creatingText, setCreatingText] = useState(false);
  const [creatingVoice, setCreatingVoice] = useState(false);
  const [actionBusy, setActionBusy] = useState("");
  const [feedback, setFeedback] = useState(null);

  const syncSelectedDraft = useCallback((draft) => {
    setSelectedDraft(draft);
    setConfirmChecked(false);
    setResolveOpenItemId("");
    if (draft) {
      setEditItems(toEditableItems(draft.items || []));
      setEditPemasok(draft.nama_pemasok || "");
      setEditTanggal(draft.tanggal_pembelian || "");
    } else {
      setEditItems([]);
      setEditPemasok("");
      setEditTanggal("");
    }
  }, []);

  const loadDrafts = useCallback(
    async ({ selectId = null } = {}) => {
      setDraftsLoading(true);
      setDraftsError("");
      try {
        const query = { limit: 30, status: statusFilter };
        if (sourceFilter !== "all") query.sumber_input = sourceFilter;

        const res = await pembelianApi.listDrafts(query);
        const items = res?.data?.items || [];
        setDrafts(items);

        if (selectId) {
          const found = items.find((d) => d.id === selectId) || null;
          if (found) syncSelectedDraft(found);
        } else if (selectedDraft) {
          const refreshed = items.find((d) => d.id === selectedDraft.id);
          if (refreshed) {
            syncSelectedDraft(refreshed);
          } else if (statusFilter === "draft") {
            syncSelectedDraft(null);
          }
        }
      } catch (err) {
        setDraftsError(
          formatApiError(err, "Gagal memuat daftar draft pembelian.")
        );
      } finally {
        setDraftsLoading(false);
      }
    },
    [selectedDraft, sourceFilter, statusFilter, syncSelectedDraft]
  );

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        loadDrafts();
      }
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, sourceFilter]);

  useEffect(() => {
    let active = true;
    pembelianApi
      .getDraftMasterOptions()
      .then((res) => {
        if (!active) return;
        const opts = res?.data?.items || [];
        setMasterOptions(opts);
        if (opts.length > 0) {
          setResolveBahanId(opts[0].id);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleSelectDraft(draftId) {
    setFeedback(null);
    setActionBusy("load-detail");
    try {
      const res = await pembelianApi.getDraft(draftId);
      if (res?.data?.draft) {
        syncSelectedDraft(res.data.draft);
      }
    } catch (err) {
      setFeedback({
        type: "error",
        text: formatApiError(err, "Gagal mengambil detail draft pembelian."),
      });
    } finally {
      setActionBusy("");
    }
  }

  async function handleCreateTextDraft(event) {
    event.preventDefault();
    if (creatingText || creatingVoice) return;

    const trimmed = textInput.trim();
    if (!trimmed) {
      setFeedback({
        type: "error",
        text: "Masukkan catatan belanja terlebih dahulu.",
      });
      return;
    }

    setCreatingText(true);
    setFeedback(null);
    try {
      const res = await pembelianApi.createDraft({
        sumber_input: "web",
        metode_input: "teks",
        input_asli: trimmed,
      });
      const created = res?.data?.draft;
      setTextInput("");
      setStatusFilter("draft");
      setSourceFilter("all");
      if (created) {
        syncSelectedDraft(created);
      }
      await loadDrafts({ selectId: created?.id || null });
      setFeedback({
        type: "success",
        text: "Draft pembelian berhasil dibuat. Periksa hasil ekstraksi sebelum konfirmasi.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: formatApiError(err, "Gagal memproses catatan belanja."),
      });
    } finally {
      setCreatingText(false);
    }
  }

  async function handleCreateVoiceDraft(event) {
    event.preventDefault();
    if (creatingVoice || creatingText) return;
    if (!voiceFile) {
      setFeedback({
        type: "error",
        text: "Pilih file audio voice note terlebih dahulu.",
      });
      return;
    }

    setCreatingVoice(true);
    setFeedback(null);
    try {
      const res = await pembelianApi.createVoiceDraft(voiceFile, {
        filename: voiceFile.name,
        contentType: voiceFile.type || "audio/ogg",
        query: { sumber_input: "web" },
      });
      const created = res?.data?.draft;
      setVoiceFile(null);
      setStatusFilter("draft");
      setSourceFilter("all");
      if (created) {
        syncSelectedDraft(created);
      }
      await loadDrafts({ selectId: created?.id || null });
      setFeedback({
        type: "success",
        text: "Voice note berhasil ditranskrip menjadi draft pembelian.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: formatApiError(err, "Gagal memproses voice note."),
      });
    } finally {
      setCreatingVoice(false);
    }
  }

  function updateEditItem(index, field, value) {
    setEditItems((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
    );
  }

  async function handleSaveDraftChanges() {
    if (!selectedDraft || actionBusy) return;
    setActionBusy("save");
    setFeedback(null);

    try {
      const payload = {
        nama_pemasok: editPemasok.trim() || null,
        ...(editTanggal ? { tanggal_pembelian: editTanggal } : {}),
        items: editItems.map((it) => ({
          ...(it.item_id ? { item_id: it.item_id } : {}),
          ...(it.bahan_baku_id ? { bahan_baku_id: it.bahan_baku_id } : {}),
          nama_bahan: it.nama_bahan.trim(),
          jumlah: Number(it.jumlah),
          ...(it.satuan_id ? { satuan_id: it.satuan_id } : {}),
          satuan: it.satuan.trim(),
          harga_satuan: Number(it.harga_satuan),
        })),
      };

      const res = await pembelianApi.updateDraft(selectedDraft.id, payload);
      const updated = res?.data?.draft;
      if (updated) {
        syncSelectedDraft(updated);
        await loadDrafts({ selectId: updated.id });
      }
      setFeedback({
        type: "success",
        text: "Perubahan item draft berhasil disimpan.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: formatApiError(err, "Gagal menyimpan perubahan draft."),
      });
    } finally {
      setActionBusy("");
    }
  }

  function openResolveForm(item) {
    setResolveOpenItemId(item.item_id);
    setResolveMode("link_master");
    setResolveNewName(item.nama_bahan || "");
    setResolveNewUnit(item.satuan || "gram");
    setResolveSaveAlias(true);
    if (!resolveBahanId && masterOptions.length > 0) {
      setResolveBahanId(masterOptions[0].id);
    }
  }

  async function handleResolveItem(event) {
    event.preventDefault();
    if (!selectedDraft || !resolveOpenItemId || actionBusy) return;

    setActionBusy("resolve");
    setFeedback(null);
    try {
      const body =
        resolveMode === "link_master"
          ? {
              item_id: resolveOpenItemId,
              action: "link_master",
              bahan_baku_id: resolveBahanId,
              save_as_alias: resolveSaveAlias,
            }
          : {
              item_id: resolveOpenItemId,
              action: "create_master",
              nama_bahan: resolveNewName.trim(),
              satuan_dasar: resolveNewUnit.trim(),
              save_as_alias: resolveSaveAlias,
            };

      const res = await pembelianApi.resolveDraftItem(selectedDraft.id, body);
      const updated = res?.data?.draft;
      if (updated) {
        syncSelectedDraft(updated);
        await loadDrafts({ selectId: updated.id });
      }
      setResolveOpenItemId("");
      setFeedback({
        type: "success",
        text: "Item berhasil dicocokkan dengan master bahan baku.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: formatApiError(err, "Gagal menyelesaikan pencocokan item."),
      });
    } finally {
      setActionBusy("");
    }
  }

  async function handleConfirmDraft() {
    if (!selectedDraft || actionBusy) return;
    if (!confirmChecked) {
      setFeedback({
        type: "error",
        text: "Centang konfirmasi pemeriksaan data terlebih dahulu.",
      });
      return;
    }

    setActionBusy("confirm");
    setFeedback(null);
    try {
      await pembelianApi.confirmDraft(selectedDraft.id);
      syncSelectedDraft(null);
      await loadDrafts();
      if (typeof onConfirmed === "function") {
        await onConfirmed();
      }
      setFeedback({
        type: "success",
        text: "Pembelian berhasil dikonfirmasi, tersimpan di Riwayat Catatan Belanja, dan persediaan diperbarui.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: formatApiError(err, "Gagal mengonfirmasi draft pembelian."),
      });
    } finally {
      setActionBusy("");
    }
  }

  async function handleCancelDraft() {
    if (!selectedDraft || actionBusy) return;
    setActionBusy("cancel");
    setFeedback(null);
    try {
      await pembelianApi.cancelDraft(selectedDraft.id);
      syncSelectedDraft(null);
      await loadDrafts();
      setFeedback({
        type: "success",
        text: "Draft pembelian berhasil dibatalkan.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: formatApiError(err, "Gagal membatalkan draft pembelian."),
      });
    } finally {
      setActionBusy("");
    }
  }

  const isDraftEditable = selectedDraft?.status === "draft";
  const needsReviewItems = (selectedDraft?.items || []).filter(
    (it) => it.match_status === "needs_review"
  );
  const hasNeedsReview = needsReviewItems.length > 0;

  return (
    <div className="dc-draft">
      <section className="dc-record__panel dc-draft__input-panel">
        <header className="dc-record__section-head">
          <div>
            <h3>Catat belanja baru (AI Draft)</h3>
            <p>
              Masukkan catatan belanja teks atau unggah voice note untuk
              diproses menjadi draft sebelum masuk ke riwayat.
            </p>
          </div>
        </header>

        <div className="dc-draft__input-grid">
          <form className="dc-draft__form" onSubmit={handleCreateTextDraft}>
            <label className="dc-draft__label">
              <span>Catatan belanja teks</span>
              <textarea
                rows={3}
                placeholder="Contoh: Beli terigu 6 kg @12.000, wijen 1 kg @75.000"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                disabled={creatingText || creatingVoice}
              />
            </label>
            <button
              type="submit"
              className="dc-dash__btn dc-dash__btn--red"
              disabled={creatingText || creatingVoice}
            >
              {creatingText ? "Memproses teks..." : "Buat draft dari teks"}
            </button>
          </form>

          <form className="dc-draft__form" onSubmit={handleCreateVoiceDraft}>
            <label className="dc-draft__label">
              <span>Unggah voice note (ogg, wav, mp3, m4a, webm)</span>
              <input
                type="file"
                accept="audio/*"
                onChange={(e) => setVoiceFile(e.target.files?.[0] || null)}
                disabled={creatingVoice || creatingText}
              />
            </label>
            <button
              type="submit"
              className="dc-dash__btn"
              disabled={creatingVoice || creatingText || !voiceFile}
            >
              {creatingVoice ? "Mentranskrip audio..." : "Proses voice note"}
            </button>
          </form>
        </div>

        {feedback && (
          <p
            className="dc-record__notice"
            role={feedback.type === "error" ? "alert" : "status"}
            style={{
              marginTop: "12px",
              color: feedback.type === "error" ? "#c94135" : "#008464",
              fontWeight: 600,
            }}
          >
            {feedback.text}
          </p>
        )}
      </section>

      <section className="dc-record__panel dc-draft__list-panel">
        <header className="dc-record__section-head">
          <div>
            <h3>Daftar draft review pembelian</h3>
            <p>
              Draft yang masuk dari Telegram maupun Dashboard Web. Pilih draft
              untuk memeriksa, mengedit, dan mengonfirmasi.
            </p>
          </div>
          <div className="dc-draft__filters">
            <select
              aria-label="Filter status draft"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="draft">Menunggu review</option>
              <option value="all">Semua status</option>
              <option value="confirmed">Terkonfirmasi</option>
              <option value="cancelled">Dibatalkan</option>
              <option value="expired">Kedaluwarsa</option>
            </select>
            <select
              aria-label="Filter sumber draft"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
            >
              <option value="all">Semua sumber</option>
              <option value="telegram">Telegram</option>
              <option value="web">Web</option>
            </select>
            <button
              type="button"
              className="dc-dash__btn"
              onClick={() => loadDrafts()}
              disabled={draftsLoading}
            >
              {draftsLoading ? "Memuat..." : "Muat ulang"}
            </button>
          </div>
        </header>

        {draftsError && (
          <p className="dc-record__notice" role="alert" style={{ color: "#c94135" }}>
            {draftsError}
          </p>
        )}

        <ul className="dc-history">
          {draftsLoading && drafts.length === 0 && (
            <li className="dc-history__empty">Memuat daftar draft pembelian...</li>
          )}
          {!draftsLoading && !draftsError && drafts.length === 0 && (
            <li className="dc-history__empty">
              Tidak ada draft pembelian pada filter ini.
            </li>
          )}
          {drafts.map((draft) => {
            const isSelected = selectedDraft?.id === draft.id;
            const unmappedCount = (draft.items || []).filter(
              (it) => it.match_status === "needs_review"
            ).length;
            return (
              <li
                key={draft.id}
                className={`dc-history__item dc-draft__item${
                  isSelected ? " is-selected" : ""
                }`}
              >
                <div className="dc-history__main">
                  <strong>
                    {draft.sumber_input === "telegram" ? "[Telegram]" : "[Web]"}{" "}
                    {draft.nama_pemasok ||
                      `Draft ${formatShortIndonesianDate(draft.tanggal_pembelian)}`}
                  </strong>
                  <span className="dc-history__meta">
                    {formatShortIndonesianDate(draft.tanggal_pembelian)} ·{" "}
                    {(draft.items || []).length} item ·{" "}
                    {draft.metode_input === "suara" ? "Voice note" : "Teks"}
                    {draft.metadata_ekstraksi?.telegram_user_id
                      ? ` · TG User ${draft.metadata_ekstraksi.telegram_user_id}`
                      : ""}
                    {unmappedCount > 0
                      ? ` · ${unmappedCount} item perlu pencocokan`
                      : ""}
                  </span>
                  {draft.input_asli && (
                    <p className="dc-history__note">{draft.input_asli}</p>
                  )}
                </div>
                <div className="dc-history__side">
                  <strong>{formatRupiah(draft.total_estimasi)}</strong>
                  <span
                    className={`dc-history__badge${
                      draft.status === "confirmed" ? " is-ok" : ""
                    }`}
                  >
                    {DRAFT_STATUS_LABELS[draft.status] || draft.status}
                  </span>
                  <button
                    type="button"
                    className="dc-dash__btn"
                    style={{ marginTop: "6px", height: "32px", padding: "0 12px" }}
                    onClick={() => handleSelectDraft(draft.id)}
                  >
                    {isSelected ? "Sedang dibuka" : "Review"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {selectedDraft && (
        <section className="dc-record__panel dc-draft__review-panel">
          <header className="dc-record__section-head">
            <div>
              <h3>
                Detail Draft ({selectedDraft.sumber_input === "telegram" ? "Telegram" : "Web"})
              </h3>
              <p>
                Status:{" "}
                <strong>
                  {DRAFT_STATUS_LABELS[selectedDraft.status] || selectedDraft.status}
                </strong>{" "}
                · Total estimasi:{" "}
                <strong>{formatRupiah(selectedDraft.total_estimasi)}</strong>
              </p>
            </div>
          </header>

          {selectedDraft.input_asli && (
            <p className="dc-record__notice" style={{ marginBottom: "12px" }}>
              <strong>Input asli:</strong> {selectedDraft.input_asli}
            </p>
          )}

          {hasNeedsReview && isDraftEditable && (
            <p
              className="dc-record__notice"
              role="status"
              style={{ marginBottom: "12px", color: "#995000", fontWeight: 600 }}
            >
              {needsReviewItems.length} item belum cocok dengan master bahan baku.
              Selesaikan pencocokan item terlebih dahulu sebelum mengonfirmasi.
            </p>
          )}

          <div className="dc-draft__meta-inputs">
            <label className="dc-draft__label">
              <span>Tanggal pembelian</span>
              <input
                type="date"
                value={editTanggal}
                onChange={(e) => setEditTanggal(e.target.value)}
                disabled={!isDraftEditable || Boolean(actionBusy)}
              />
            </label>
            <label className="dc-draft__label">
              <span>Nama pemasok (opsional)</span>
              <input
                type="text"
                placeholder="Contoh: Toko Bahan Kue Jaya"
                value={editPemasok}
                onChange={(e) => setEditPemasok(e.target.value)}
                disabled={!isDraftEditable || Boolean(actionBusy)}
              />
            </label>
          </div>

          <div className="dc-record__table-scroll">
            <table className="dc-record__table">
              <thead>
                <tr>
                  <th>Nama bahan</th>
                  <th>Jumlah</th>
                  <th>Satuan</th>
                  <th>Harga satuan</th>
                  <th>Subtotal</th>
                  <th>Status pencocokan</th>
                </tr>
              </thead>
              <tbody>
                {editItems.map((item, idx) => (
                  <tr key={item.item_id || idx}>
                    <td>
                      <input
                        type="text"
                        aria-label={`Nama bahan item ${idx + 1}`}
                        value={item.nama_bahan}
                        onChange={(e) =>
                          updateEditItem(idx, "nama_bahan", e.target.value)
                        }
                        disabled={!isDraftEditable || Boolean(actionBusy)}
                        className="dc-draft__cell-input"
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        step="any"
                        min="0.0001"
                        aria-label={`Jumlah item ${idx + 1}`}
                        value={item.jumlah}
                        onChange={(e) =>
                          updateEditItem(idx, "jumlah", e.target.value)
                        }
                        disabled={!isDraftEditable || Boolean(actionBusy)}
                        className="dc-draft__cell-input dc-draft__cell-input--sm"
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        aria-label={`Satuan item ${idx + 1}`}
                        value={item.satuan}
                        onChange={(e) =>
                          updateEditItem(idx, "satuan", e.target.value)
                        }
                        disabled={!isDraftEditable || Boolean(actionBusy)}
                        className="dc-draft__cell-input dc-draft__cell-input--sm"
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        aria-label={`Harga satuan item ${idx + 1}`}
                        value={item.harga_satuan}
                        onChange={(e) =>
                          updateEditItem(idx, "harga_satuan", e.target.value)
                        }
                        disabled={!isDraftEditable || Boolean(actionBusy)}
                        className="dc-draft__cell-input dc-draft__cell-input--sm"
                      />
                    </td>
                    <td>
                      {formatRupiah(
                        (Number(item.jumlah) || 0) * (Number(item.harga_satuan) || 0)
                      )}
                    </td>
                    <td>
                      <span>
                        {MATCH_STATUS_LABELS[item.match_status] || item.match_status}
                      </span>
                      {isDraftEditable &&
                        item.match_status === "needs_review" &&
                        item.item_id && (
                          <button
                            type="button"
                            className="dc-dash__btn"
                            style={{
                              marginLeft: "8px",
                              height: "28px",
                              padding: "0 10px",
                              fontSize: "12px",
                            }}
                            onClick={() => openResolveForm(item)}
                          >
                            Selesaikan
                          </button>
                        )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {isDraftEditable && resolveOpenItemId && (
            <form className="dc-draft__resolve-box" onSubmit={handleResolveItem}>
              <h4>Cocokkan item dengan master bahan baku</h4>
              <div className="dc-draft__resolve-row">
                <select
                  value={resolveMode}
                  onChange={(e) => setResolveMode(e.target.value)}
                >
                  <option value="link_master">Tautkan ke master bahan</option>
                  <option value="create_master">Buat master bahan baru</option>
                </select>
                {resolveMode === "link_master" ? (
                  <select
                    value={resolveBahanId}
                    onChange={(e) => setResolveBahanId(e.target.value)}
                  >
                    {masterOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.nama_bahan} ({opt.satuan_dasar})
                      </option>
                    ))}
                  </select>
                ) : (
                  <>
                    <input
                      type="text"
                      placeholder="Nama bahan master"
                      value={resolveNewName}
                      onChange={(e) => setResolveNewName(e.target.value)}
                    />
                    <input
                      type="text"
                      placeholder="Satuan dasar"
                      value={resolveNewUnit}
                      onChange={(e) => setResolveNewUnit(e.target.value)}
                    />
                  </>
                )}
                <label className="dc-draft__checkbox">
                  <input
                    type="checkbox"
                    checked={resolveSaveAlias}
                    onChange={(e) => setResolveSaveAlias(e.target.checked)}
                  />
                  <span>Simpan sebagai alias</span>
                </label>
                <button
                  type="submit"
                  className="dc-dash__btn dc-dash__btn--red"
                  disabled={Boolean(actionBusy)}
                >
                  {actionBusy === "resolve" ? "Menyimpan..." : "Simpan pencocokan"}
                </button>
                <button
                  type="button"
                  className="dc-dash__btn"
                  onClick={() => setResolveOpenItemId("")}
                >
                  Tutup
                </button>
              </div>
            </form>
          )}

          {isDraftEditable && (
            <div className="dc-draft__actions">
              <label className="dc-draft__checkbox">
                <input
                  type="checkbox"
                  checked={confirmChecked}
                  onChange={(e) => setConfirmChecked(e.target.checked)}
                  disabled={Boolean(actionBusy)}
                />
                <span>
                  Saya sudah memeriksa seluruh bahan, satuan, dan harga pada draft
                  ini
                </span>
              </label>

              <div className="dc-draft__btn-group">
                <button
                  type="button"
                  className="dc-dash__btn"
                  onClick={handleSaveDraftChanges}
                  disabled={Boolean(actionBusy)}
                >
                  {actionBusy === "save" ? "Menyimpan..." : "Simpan perubahan"}
                </button>
                <button
                  type="button"
                  className="dc-dash__btn dc-dash__btn--red"
                  onClick={handleConfirmDraft}
                  disabled={!confirmChecked || hasNeedsReview || Boolean(actionBusy)}
                >
                  {actionBusy === "confirm"
                    ? "Mengonfirmasi..."
                    : "Konfirmasi pembelian"}
                </button>
                <button
                  type="button"
                  className="dc-dash__btn"
                  onClick={handleCancelDraft}
                  disabled={Boolean(actionBusy)}
                >
                  {actionBusy === "cancel" ? "Membatalkan..." : "Batalkan draft"}
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
