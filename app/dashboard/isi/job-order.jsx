"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import * as XLSX from "xlsx";
import { ChevronLeft, ChevronRight, LayoutGrid, Pencil, Table2, Trash2, Wrench } from "lucide-react";
import {
    tambahJobOrder,
    ubahNominal,
    ubahStatusJo,
    terimaJo,
    serahTerima,
    pindahDivisi,
    batalkanJo,
    tambahProduk,
    ubahProduk,
    hapusProduk,
    hapusJo,
} from "@/app/actions/job-order";
import { bolehAksi, bolehKelolaJo, divisiSetelah, LABEL_DIVISI, DAFTAR_DIVISI } from "@/lib/akses";
import { useUser } from "../user-provider";
import { BadgeStatus, ProgressBar, Kosong, Memuat, KELAS_INPUT, KELAS_SELECT, KELAS_LABEL, KELAS_TOMBOL, KELAS_TOMBOL_KECIL, KELAS_TOMBOL_DANGER, KELAS_TOMBOL_SEKUNDER, KELAS_TOMBOL_ICON_DANGER, KELAS_KARTU, PesanGagal, PesanBerhasil, KonfirmasiHapus, formatTanggal, formatRupiah, LABEL_STATUS } from "./util";
import { useToast } from "./toast";

const DAFTAR_STATUS = ["pending", "proses", "selesai", "dibatalkan"];

export function KelolaJobOrder({ onTambah }) {
    const user = useUser();
    const bolehTambah = bolehAksi(user.divisi, "tambah_job_order");
    const lihatSemua = bolehAksi(user.divisi, "lihat_semua_job_order");
    const admin = user.divisi === "admin";

    const [daftar, setDaftar] = useState(null);
    const [cari, setCari] = useState("");
    const [statusFilter, setStatusFilter] = useState("");
    const [idBuka, setIdBuka] = useState(null);
    const [gagal, setGagal] = useState(false);
    const [muat, setMuat] = useState(0);
    const [rowHapus, setRowHapus] = useState(null);
    const [hapusPending, setHapusPending] = useState(false);
    const [hapusError, setHapusError] = useState(null);
    const [tampilan, setTampilan] = useState(() => {
        try {
            return localStorage.getItem("tampilan-jo") === "grid" ? "grid" : "tabel";
        } catch {
            return "tabel"; // localStorage tidak tersedia — abaikan
        }
    });
    const [halaman, setHalaman] = useState(1);

    const segarkan = () => setMuat((n) => n + 1);

    const gantiTampilan = (nilai) => {
        setTampilan(nilai);
        try {
            localStorage.setItem("tampilan-jo", nilai);
        } catch {
            // localStorage tidak tersedia — abaikan
        }
    };

    const exportXlsx = () => {
        if (!daftar || daftar.length === 0) return;
        const baris = daftar.map((jo) => ({
            Nomor: jo.nomor,
            Pelanggan: jo.nama_pelanggan,
            Nominal: jo.nominal ?? null,
            "Tanggal Terima": formatTanggal(jo.tanggal_terima),
            "Tanggal Selesai": formatTanggal(jo.tanggal_selesai),
            Divisi: jo.divisi_pengerjaan ? LABEL_DIVISI[jo.divisi_pengerjaan] : "-",
            Persentase: jo.persentase,
            Status: LABEL_STATUS[jo.status] ?? jo.status,
            "Menunggu Terima": jo.menunggu_terima ? "Ya" : "Tidak",
            "Diterima Pada": jo.diterima_pada ? formatTanggal(jo.diterima_pada) : "-",
            Produk: jo.produk.map((p) => `${p.nama} x${p.jumlah}`).join("; "),
        }));
        const ws = XLSX.utils.json_to_sheet(baris);
        ws["!cols"] = [
            { wch: 20 },
            { wch: 28 },
            { wch: 16 },
            { wch: 14 },
            { wch: 14 },
            { wch: 18 },
            { wch: 10 },
            { wch: 12 },
            { wch: 14 },
            { wch: 14 },
            { wch: 40 },
        ];
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Job Order");
        const tanggal = new Date().toISOString().slice(0, 10);
        XLSX.writeFile(wb, `job-order-${tanggal}.xlsx`);
    };

    const mintaHapus = (row) => {
        setHapusError(null);
        setRowHapus(row);
    };

    const konfirmasiHapus = async () => {
        if (!rowHapus) return;
        setHapusPending(true);
        setHapusError(null);
        const fd = new FormData();
        fd.set("nomor", rowHapus.nomor);
        const hasil = await hapusJo(fd);
        setHapusPending(false);
        if (hasil?.errors) {
            setHapusError(hasil.errors[0]);
        } else {
            setRowHapus(null);
            setIdBuka(null);
            segarkan();
        }
    };

    useEffect(() => {
        let batal = false;
        fetch("/api/job-orders")
            .then((r) => {
                if (!r.ok) throw new Error();
                return r.json();
            })
            .then((j) => {
                if (!batal) setDaftar(j);
            })
            .catch(() => {
                if (!batal) setGagal(true);
            });
        return () => {
            batal = true;
        };
    }, [muat]);

    if (gagal) return <p className="text-[14px] text-primary">Gagal memuat job order.</p>;
    if (!daftar) return <Memuat />;

    const terfilter = daftar.filter(
        (jo) =>
            (!statusFilter || jo.status === statusFilter) &&
            (!cari || jo.nomor.toLowerCase().includes(cari.toLowerCase()) || String(jo.nama_pelanggan).toLowerCase().includes(cari.toLowerCase()))
    );

    const PER_HALAMAN = 10;
    const totalHalaman = Math.max(1, Math.ceil(terfilter.length / PER_HALAMAN));
    const halamanAktif = Math.min(halaman, totalHalaman);
    const tampilanData = terfilter.slice((halamanAktif - 1) * PER_HALAMAN, halamanAktif * PER_HALAMAN);

    const kolomLebar = lihatSemua ? 9 : 8;

    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-wrap gap-3 items-center">
                <input
                    type="text"
                    placeholder="Cari nomor JO / nama pelanggan..."
                    value={cari}
                    onChange={(e) => {
                        setCari(e.target.value);
                        setHalaman(1);
                    }}
                    className={`${KELAS_INPUT} w-64`}
                />
                <select
                    value={statusFilter}
                        onChange={(e) => {
                            setStatusFilter(e.target.value);
                            setHalaman(1);
                        }}
                        className={KELAS_SELECT}
                >
                    <option value="">Semua status</option>
                    {DAFTAR_STATUS.map((s) => (
                        <option key={s} value={s}>
                            {s}
                        </option>
                    ))}
                </select>
                <button
                    type="button"
                    onClick={exportXlsx}
                    disabled={!daftar || daftar.length === 0}
                    className={KELAS_TOMBOL_KECIL}
                >
                    Export XLSX
                </button>
                <span className="tnum text-[13px] text-ink-mute ml-auto">{terfilter.length} job order</span>
                <TampilanToggle tampilan={tampilan} onGanti={gantiTampilan} />
                {bolehTambah && (
                    <button type="button" onClick={onTambah} className={KELAS_TOMBOL}>
                        + Tambah Job Order
                    </button>
                )}
            </div>

            {terfilter.length === 0 ? (
                <Kosong pesan="Tidak ada job order yang cocok." />
            ) : tampilan === "grid" ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                    {tampilanData.map((jo) => (
                        <KartuJo
                            key={jo.nomor}
                            row={jo}
                            idBuka={idBuka}
                            setIdBuka={setIdBuka}
                            segarkan={segarkan}
                            admin={admin}
                            onMintaHapus={mintaHapus}
                        />
                    ))}
                </div>
            ) : (
                <div className="overflow-x-auto bg-canvas border border-hairline/40 shadow-lift-1">
                    <table className="w-full text-[14px] tnum">
                        <thead>
                            <tr className="text-left text-ink-mute bg-canvas-soft border-b border-hairline/40">
                                <th className="px-3 py-2 font-normal text-[11px] uppercase tracking-[0.1px]">Nomor</th>
                                <th className="px-3 py-2 font-normal text-[11px] uppercase tracking-[0.1px]">Pelanggan</th>
                                <th className="px-3 py-2 font-normal text-[11px] uppercase tracking-[0.1px]">Nominal</th>
                                <th className="px-3 py-2 font-normal text-[11px] uppercase tracking-[0.1px]">Terima</th>
                                <th className="px-3 py-2 font-normal text-[11px] uppercase tracking-[0.1px]">Selesai</th>
                                {lihatSemua && <th className="px-3 py-2 font-normal text-[11px] uppercase tracking-[0.1px]">Divisi</th>}
                                <th className="px-3 py-2 font-normal text-[11px] uppercase tracking-[0.1px]">Persentase</th>
                                <th className="px-3 py-2 font-normal text-[11px] uppercase tracking-[0.1px]">Status</th>
                                <th className="px-3 py-2 font-normal text-[11px] uppercase tracking-[0.1px]">Aksi</th>
                            </tr>
                        </thead>
                        <tbody>
                            {tampilanData.map((jo) => (
                                <JobOrderBaris
                                    key={jo.nomor}
                                    row={jo}
                                    kolom={kolomLebar}
                                    lihatSemua={lihatSemua}
                                    idBuka={idBuka}
                                    setIdBuka={setIdBuka}
                                    segarkan={segarkan}
                                    admin={admin}
                                    onMintaHapus={mintaHapus}
                                />
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            <Paging
                halaman={halamanAktif}
                totalHalaman={totalHalaman}
                total={terfilter.length}
                perHalaman={PER_HALAMAN}
                onGanti={(h) => setHalaman(h)}
            />

            {rowHapus && (
                <KonfirmasiHapus
                    judul="Hapus Job Order"
                    pesan={`Hapus job order ${rowHapus.nomor} (${rowHapus.nama_pelanggan}) secara permanen? Seluruh data produk ikut terhapus dan tidak dapat dikembalikan.`}
                    onBatal={() => setRowHapus(null)}
                    onHapus={konfirmasiHapus}
                    pending={hapusPending}
                    error={hapusError}
                />
            )}
        </div>
    );
}

function JobOrderBaris({ row, kolom, lihatSemua, idBuka, setIdBuka, segarkan, admin, onMintaHapus }) {
    const terbuka = idBuka === row.nomor;
    const menunggu = row.status !== "selesai" && row.status !== "dibatalkan" && row.menunggu_terima;

    return (
        <>
            <tr className="border-b border-hairline/40 last:border-0 hover:bg-primary/5 transition-colors duration-200">
                <td className="px-3 py-2 tnum text-[13px] text-ink-secondary whitespace-nowrap">{row.nomor}</td>
                <td className="px-3 py-2 ">{row.nama_pelanggan}</td>
                <td className="px-3 py-2 tnum whitespace-nowrap text-[13px]">
                    {row.nominal == null ? <span className="text-ink-mute">-</span> : formatRupiah(row.nominal)}
                </td>
                <td className="px-3 py-2 tnum whitespace-nowrap text-ink-mute">{formatTanggal(row.tanggal_terima)}</td>
                <td className="px-3 py-2 tnum whitespace-nowrap text-ink-mute">{formatTanggal(row.tanggal_selesai)}</td>
                {lihatSemua && (
                    <td className="px-3 py-2 whitespace-nowrap text-[13px]">
                        {row.divisi_pengerjaan ? LABEL_DIVISI[row.divisi_pengerjaan] : <span className="text-ink-mute">-</span>}
                    </td>
                )}
                <td className="px-3 py-2 ">
                    <ProgressBar persentase={row.persentase} />
                </td>
                <td className="px-3 py-2 ">
                    <BadgeStatus status={row.status} />
                    {menunggu && (
                        <span className="block mt-1 px-2 py-1 border border-primary/40 border-dashed bg-canvas text-primary text-[11px] whitespace-nowrap">
                            Menunggu terima
                        </span>
                    )}
                </td>
                <td className="px-3 py-2 ">
                    <div className="flex gap-2">
                        <button type="button" onClick={() => setIdBuka(terbuka ? null : row.nomor)} className={KELAS_TOMBOL_KECIL}>
                            {terbuka ? "Tutup" : "Detail"}
                        </button>
                        {admin && (
                            <button type="button" onClick={() => onMintaHapus(row)} className={KELAS_TOMBOL_DANGER}>
                                Hapus
                            </button>
                        )}
                    </div>
                </td>
            </tr>
            {terbuka && (
                <tr>
                    <td colSpan={kolom}>
                        <PanelJo row={row} segarkan={segarkan} />
                    </td>
                </tr>
            )}
        </>
    );
}

function TampilanToggle({ tampilan, onGanti }) {
    const tombol = (nilai, label, Ikon) => (
        <button
            type="button"
            onClick={() => onGanti(nilai)}
            aria-pressed={tampilan === nilai}
            className={`inline-flex items-center gap-1.5 px-2 py-1 text-[13px] leading-none transition-colors duration-200 hover:cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                tampilan === nilai
                    ? "bg-canvas text-ink border border-hairline/40 shadow-lift-1"
                    : "text-ink-mute border border-transparent hover:text-ink"
            }`}
        >
            <Ikon size={15} aria-hidden />
            {label}
        </button>
    );

    return (
        <div className="inline-flex items-center gap-1 p-1 bg-canvas-soft border border-hairline/40" role="group" aria-label="Tampilan daftar job order">
            {tombol("tabel", "Tabel", Table2)}
            {tombol("grid", "Grid", LayoutGrid)}
        </div>
    );
}

function KartuJo({ row, idBuka, setIdBuka, segarkan, admin, onMintaHapus }) {
    const terbuka = idBuka === row.nomor;
    const menunggu = row.status !== "selesai" && row.status !== "dibatalkan" && row.menunggu_terima;

    return (
        <>
            <div className="bg-canvas border border-hairline/40 p-4 shadow-lift-1 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                    <span className="tnum text-[13px] text-ink-secondary whitespace-nowrap">{row.nomor}</span>
                    <BadgeStatus status={row.status} />
                </div>
                <p className="text-[14px] text-ink">{row.nama_pelanggan}</p>
                <p className="text-[14px] tnum text-ink">
                    {row.nominal == null ? (
                        <span className="text-[13px] text-ink-mute">Nominal belum diisi</span>
                    ) : (
                        formatRupiah(row.nominal)
                    )}
                </p>
                <div className="flex flex-col gap-1 text-[13px] text-ink-mute tnum">
                    <span>
                        Mulai {formatTanggal(row.tanggal_terima)} · Estimasi {formatTanggal(row.tanggal_selesai)}
                    </span>
                    <span>{row.divisi_pengerjaan ? LABEL_DIVISI[row.divisi_pengerjaan] : "-"}</span>
                </div>
                <ProgressBar persentase={row.persentase} />
                {menunggu && (
                    <span className="self-start px-2 py-1 border border-primary/40 border-dashed bg-canvas text-primary text-[11px] whitespace-nowrap">
                        Menunggu terima
                    </span>
                )}
                <div className="flex gap-2 mt-auto pt-1">
                    <button type="button" onClick={() => setIdBuka(terbuka ? null : row.nomor)} className={KELAS_TOMBOL_KECIL}>
                        {terbuka ? "Tutup" : "Detail"}
                    </button>
                    {admin && (
                        <button type="button" onClick={() => onMintaHapus(row)} className={KELAS_TOMBOL_DANGER}>
                            Hapus
                        </button>
                    )}
                </div>
            </div>
            {terbuka && (
                <div className="col-span-full">
                    <PanelJo row={row} segarkan={segarkan} />
                </div>
            )}
        </>
    );
}

function Paging({ halaman, totalHalaman, total, perHalaman, onGanti }) {
    if (total <= perHalaman) return null;

    const mulai = (halaman - 1) * perHalaman + 1;
    const akhir = Math.min(halaman * perHalaman, total);

    return (
        <nav className="flex justify-end" aria-label="Halaman job order">
            <div className="flex flex-wrap items-center gap-3">
                <span className="tnum text-[13px] text-ink-mute">
                    {mulai}–{akhir} dari {total} · Halaman {halaman}/{totalHalaman}
                </span>
                <button
                    type="button"
                    onClick={() => onGanti(halaman - 1)}
                    disabled={halaman <= 1}
                    className={`${KELAS_TOMBOL_KECIL} gap-1`}
                    aria-label="Halaman sebelumnya"
                >
                    <ChevronLeft size={14} aria-hidden />
                    Sebelumnya
                </button>
                <button
                    type="button"
                    onClick={() => onGanti(halaman + 1)}
                    disabled={halaman >= totalHalaman}
                    className={`${KELAS_TOMBOL_KECIL} gap-1`}
                    aria-label="Halaman berikutnya"
                >
                    Berikutnya
                    <ChevronRight size={14} aria-hidden />
                </button>
            </div>
        </nav>
    );
}

function PanelJo({ row, segarkan }) {
    const user = useUser();
    const bolehKelola = bolehKelolaJo(user.divisi, row.divisi_pengerjaan);
    const bolehUbahNominal = bolehAksi(user.divisi, "ubah_nominal");
    const admin = user.divisi === "admin";
    const aktif = row.status !== "selesai" && row.status !== "dibatalkan" && row.divisi_pengerjaan !== null;
    const berikut = row.divisi_pengerjaan ? divisiSetelah(row.divisi_pengerjaan) : null;
    const penerima = row.divisi_pengerjaan !== null && user.divisi === row.divisi_pengerjaan;
    const perluTerima = aktif && row.menunggu_terima && penerima;
    const menungguInfo = aktif && row.menunggu_terima && !penerima;
    const { toast, tumpukan } = useToast();
    const adaAksiUtama = perluTerima || (bolehKelola && aktif && !row.menunggu_terima);
    const adaBagianAksi = perluTerima || (bolehKelola && aktif) || (admin && aktif);

    const teksStatus =
        aktif && row.divisi_pengerjaan ? (
            <>
                Sedang dikerjakan <span className="font-normal">{LABEL_DIVISI[row.divisi_pengerjaan]}</span>
            </>
        ) : row.status === "selesai" ? (
            "Job order selesai"
        ) : row.status === "dibatalkan" ? (
            "Job order dibatalkan"
        ) : (
            "Menunggu dikerjakan"
        );

    return (
        <div className="p-4 bg-canvas-soft border border-hairline/40 flex flex-col gap-4">
            {tumpukan}

            {/* A. Header status */}
            <div className="bg-canvas border border-hairline/40 p-4 shadow-lift-1 flex flex-wrap items-center gap-3">
                <span className="flex items-center justify-center w-9 h-9 bg-primary-subdued/30 text-primary shrink-0" aria-hidden>
                    <Wrench size={18} />
                </span>
                <div className="flex flex-col gap-0.5 min-w-0">
                    <p className="text-[12px] uppercase tracking-[0.1px] text-ink-mute">Status pengerjaan</p>
                    <p className="text-[15px] text-ink">{teksStatus}</p>
                </div>
                <div className="flex flex-col gap-0.5 min-w-0">
                    <p className="text-[12px] uppercase tracking-[0.1px] text-ink-mute">Nominal</p>
                    <p className="text-[15px] text-ink tnum">
                        {row.nominal == null ? <span className="text-ink-mute">Belum diisi (null)</span> : formatRupiah(row.nominal)}
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 ml-auto">
                    <BadgeStatus status={row.status} />
                    {bolehUbahNominal && <FormNominal row={row} segarkan={segarkan} toast={toast} />}
                    {menungguInfo && (
                        <span className="inline-flex px-2 py-1 border border-primary/40 border-dashed bg-canvas text-primary text-[11px] tracking-[0.1px] whitespace-nowrap">
                            Menunggu konfirmasi {LABEL_DIVISI[row.divisi_pengerjaan]}
                        </span>
                    )}
                    {perluTerima && (
                        <span className="inline-flex px-2 py-1 border border-primary/40 border-dashed bg-canvas text-primary text-[11px] tracking-[0.1px] whitespace-nowrap">
                            Belum dikonfirmasi diterima
                        </span>
                    )}
                    {bolehKelola && aktif && !row.menunggu_terima && <FormProgress row={row} segarkan={segarkan} toast={toast} />}
                </div>
                {aktif && row.divisi_pengerjaan && (
                    <div className="basis-full flex flex-wrap items-center gap-3 text-[13px] pt-3 mt-1 border-t border-hairline/40">
                        {perluTerima && (
                            <span className="text-primary">
                                Job order dititipkan ke divisi Anda — klik &quot;Terima&quot; untuk mulai menghitung durasi.
                            </span>
                        )}
                        {row.diterima_pada ? (
                            <>
                                <span className="tnum text-ink-mute">Masuk divisi {formatTanggal(row.diterima_pada)}</span>
                                <DurasiDivisi sejak={row.diterima_pada} />
                            </>
                        ) : (
                            !perluTerima && <span className="text-primary">Belum dikonfirmasi diterima</span>
                        )}
                    </div>
                )}
            </div>

            {/* B. Aksi alur kerja + C. Zona berbahaya */}
            {adaBagianAksi && (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                    <div className="md:col-span-8 bg-canvas border border-hairline/40 p-4 shadow-lift-1 flex flex-col gap-4">
                        {perluTerima && <FormTerima row={row} segarkan={segarkan} toast={toast} />}
                        {bolehKelola && aktif && !row.menunggu_terima && (
                            <FormSerahTerima row={row} berikut={berikut} segarkan={segarkan} toast={toast} />
                        )}
                        {admin && aktif && (
                            <div className={`flex flex-col gap-3 ${adaAksiUtama ? "pt-3 border-t border-hairline/40" : ""}`}>
                                <div className="flex items-center gap-2">
                                    <span className="inline-flex px-2 py-1 border border-primary-subdued/40 bg-primary-subdued/20 text-primary text-[11px] tracking-[0.1px] whitespace-nowrap">
                                        Khusus Admin
                                    </span>
                                    <span className="text-[12px] uppercase tracking-[0.1px] text-ink-mute">Pindah divisi</span>
                                </div>
                                <FormAdminJo row={row} segarkan={segarkan} toast={toast} />
                            </div>
                        )}
                    </div>
                    {admin && aktif && (
                        <div className="md:col-span-4 border border-primary/40 bg-canvas p-4 shadow-lift-1 flex flex-col gap-3">
                            <h4 className="text-[12px] uppercase tracking-[0.1px] text-primary">Zona Berbahaya</h4>
                            <p className="text-[13px] text-ink-mute">
                                Membatalkan JO mengubah status permanen menjadi dibatalkan dan tidak dapat diaktifkan kembali.
                            </p>
                            <FormBatalkanJo row={row} segarkan={segarkan} toast={toast} />
                        </div>
                    )}
                </div>
            )}

            {/* D + E. Produk */}
            <div className="bg-canvas border border-hairline/40 p-4 shadow-lift-1 flex flex-col gap-3">
                <h3 className="text-[12px] uppercase tracking-[0.1px] text-ink-mute">Produk ({row.produk.length})</h3>
                {row.produk.length === 0 ? (
                    <Kosong pesan="Belum ada produk." />
                ) : (
                    <ul className="flex flex-col gap-2">
                        {row.produk.map((p) => (
                            <ItemProduk key={p.id} produk={p} bolehKelola={bolehKelola && !row.menunggu_terima} segarkan={segarkan} toast={toast} />
                        ))}
                    </ul>
                )}
                {bolehKelola && !row.menunggu_terima && row.status !== "dibatalkan" && (
                    <FormTambahProduk nomor={row.nomor} segarkan={segarkan} toast={toast} />
                )}
            </div>
        </div>
    );
}

function FormTerima({ row, segarkan, toast }) {
    const bungkus = async (prev, formData) => {
        const hasil = await terimaJo(prev, formData);
        if (hasil?.berhasil) {
            toast?.(hasil.pesan);
            segarkan();
        }
        return hasil;
    };
    const [state, action, pending] = useActionState(bungkus, undefined);

    return (
        <form action={action} className="flex flex-col gap-1">
            <input type="hidden" name="nomor" value={row.nomor} />
            <button type="submit" disabled={pending} className={`${KELAS_TOMBOL} w-full sm:w-auto`}>
                {pending ? "Memproses..." : "✓ Terima Job Order"}
            </button>
            {state?.errors?.umum && <PesanGagal pesan={state.errors.umum} />}
        </form>
    );
}

function DurasiDivisi({ sejak }) {
    const [kini, setKini] = useState(() => Date.now());

    useEffect(() => {
        const id = setInterval(() => setKini(Date.now()), 30000);
        return () => clearInterval(id);
    }, []);

    const mulai = new Date(sejak).getTime();
    if (Number.isNaN(mulai)) return null;

    const total = Math.max(0, kini - mulai);
    const menit = Math.floor(total / 60000);
    const jam = Math.floor(menit / 60);
    const hari = Math.floor(jam / 24);
    const teks = hari > 0 ? `${hari}h ${jam % 24}j ${menit % 60}m` : jam > 0 ? `${jam}j ${menit % 60}m` : `${menit}m`;

    return (
        <span className="tnum text-[13px] text-ink-mute">
            Durasi di divisi ini: <span className="font-normal text-ink">{teks}</span>
        </span>
    );
}

function FormProgress({ row, segarkan, toast }) {
    const statusBerikut = row.status === "pending" ? "proses" : "pending";
    const labelTombol = row.status === "pending" ? "Lanjutkan Proses" : "Kembalikan ke Pending";

    const bungkus = async (prev, formData) => {
        const hasil = await ubahStatusJo(prev, formData);
        if (hasil?.berhasil) {
            toast?.(hasil.pesan);
            segarkan();
        }
        return hasil;
    };
    const [state, action, pending] = useActionState(bungkus, undefined);

    return (
        <form action={action} className="flex flex-wrap items-center gap-3">
            <input type="hidden" name="nomor" value={row.nomor} />
            <input type="hidden" name="status" value={statusBerikut} />
            <button
                type="submit"
                disabled={pending}
                className="text-[13px] text-ink-mute hover:text-ink hover:underline hover:cursor-pointer underline-offset-2 disabled:opacity-60"
            >
                {pending ? "Memproses..." : labelTombol}
            </button>
            <PesanGagal pesan={state?.errors?.umum ?? state?.errors?.status} />
        </form>
    );
}

function FormNominal({ row, segarkan, toast }) {
    const bungkus = async (prev, formData) => {
        const hasil = await ubahNominal(prev, formData);
        if (hasil?.berhasil) {
            toast?.(hasil.pesan);
            segarkan();
        }
        return hasil;
    };
    const [state, action, pending] = useActionState(bungkus, undefined);

    return (
        <form action={action} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="nomor" value={row.nomor} />
            <div className="flex flex-col gap-1">
                <label className={KELAS_LABEL} htmlFor={`nominal-${row.nominal ?? "kosong"}-${row.nomor}`}>
                    Nominal (Rp)
                </label>
                <input
                    id={`nominal-${row.nominal ?? "kosong"}-${row.nomor}`}
                    name="nominal"
                    type="text"
                    inputMode="numeric"
                    defaultValue={row.nominal ?? ""}
                    placeholder="150.000.000"
                    className={`${KELAS_INPUT} w-48 tnum`}
                />
            </div>
            <button type="submit" disabled={pending} className={KELAS_TOMBOL_SEKUNDER}>
                {pending ? "..." : "Simpan"}
            </button>
            {state?.errors?.nominal && <PesanGagal pesan={state.errors.nominal} />}
            {state?.errors?.umum && <PesanGagal pesan={state.errors.umum} />}
            <p className="basis-full text-[11px] text-ink-mute">Kosongkan lalu simpan untuk mengosongkan nominal (null).</p>
        </form>
    );
}

function FormSerahTerima({ row, berikut, segarkan, toast }) {
    const bungkus = async (prev, formData) => {
        const hasil = await serahTerima(prev, formData);
        if (hasil?.berhasil) {
            toast?.(hasil.pesan);
            segarkan();
        }
        return hasil;
    };
    const [state, action, pending] = useActionState(bungkus, undefined);
    const label = berikut ? `Serah Terima ke ${LABEL_DIVISI[berikut]}` : "Tandai Selesai";

    return (
        <form action={action} className="flex flex-col gap-1">
            <input type="hidden" name="nomor" value={row.nomor} />
            <button type="submit" disabled={pending} className={`${KELAS_TOMBOL} w-full sm:w-auto`}>
                {pending ? "Memproses..." : label}
            </button>
            {state?.errors?.umum && <PesanGagal pesan={state.errors.umum} />}
        </form>
    );
}

function FormAdminJo({ row, segarkan, toast }) {
    const bungkusPindah = async (prev, formData) => {
        const hasil = await pindahDivisi(prev, formData);
        if (hasil?.berhasil) {
            toast?.(hasil.pesan);
            segarkan();
        }
        return hasil;
    };
    const [statePindah, actionPindah, pendingPindah] = useActionState(bungkusPindah, undefined);

    return (
        <form action={actionPindah} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="nomor" value={row.nomor} />
            <div className="flex flex-col gap-1 flex-1 min-w-44">
                <label className={KELAS_LABEL} htmlFor={`pindah-divisi-${row.nomor}`}>
                    Divisi tujuan
                </label>
                <select id={`pindah-divisi-${row.nomor}`} name="divisi" defaultValue={row.divisi_pengerjaan ?? ""} className={KELAS_SELECT}>
                    {DAFTAR_DIVISI.filter((d) => d !== "admin").map((d) => (
                        <option key={d} value={d}>
                            {LABEL_DIVISI[d]}
                        </option>
                    ))}
                </select>
            </div>
            <button type="submit" disabled={pendingPindah} className={KELAS_TOMBOL_SEKUNDER}>
                {pendingPindah ? "..." : "Pindahkan"}
            </button>
            {statePindah?.errors?.divisi && <PesanGagal pesan={statePindah.errors.divisi} />}
            {statePindah?.errors?.umum && <PesanGagal pesan={statePindah.errors.umum} />}
            <p className="basis-full text-[11px] text-ink-mute">
                Pemindahan oleh admin langsung aktif di divisi tujuan, tanpa perlu konfirmasi terima.
            </p>
        </form>
    );
}

function FormBatalkanJo({ row, segarkan, toast }) {
    const [batalBuka, setBatalBuka] = useState(false);
    const formBatalRef = useRef(null);
    const bungkusBatal = async (prev, formData) => {
        const hasil = await batalkanJo(prev, formData);
        if (hasil?.berhasil) {
            setBatalBuka(false);
            toast?.(hasil.pesan);
            segarkan();
        }
        return hasil;
    };
    const [stateBatal, actionBatal, pendingBatal] = useActionState(bungkusBatal, undefined);

    return (
        <>
            <form ref={formBatalRef} action={actionBatal}>
                <input type="hidden" name="nomor" value={row.nomor} />
                <button
                    type="button"
                    onClick={() => setBatalBuka(true)}
                    className={`${KELAS_TOMBOL_DANGER} w-full`}
                >
                    Batalkan JO
                </button>
                {stateBatal?.errors?.umum && <PesanGagal pesan={stateBatal.errors.umum} />}
            </form>
            {batalBuka && (
                <KonfirmasiHapus
                    judul="Batalkan Job Order"
                    pesan={`Batalkan job order ${row.nomor}? Status berubah menjadi dibatalkan, job tidak dapat diaktifkan kembali.`}
                    labelAksi="Ya, Batalkan"
                    onBatal={() => setBatalBuka(false)}
                    onHapus={() => formBatalRef.current?.requestSubmit()}
                    pending={pendingBatal}
                    error={stateBatal?.errors?.umum}
                />
            )}
        </>
    );
}

function ItemProduk({ produk, bolehKelola, segarkan, toast }) {
    const [edit, setEdit] = useState(false);
    const [hapusBuka, setHapusBuka] = useState(false);
    const [hapusPending, setHapusPending] = useState(false);
    const [hapusError, setHapusError] = useState(null);

    const hapus = async () => {
        setHapusPending(true);
        setHapusError(null);
        const fd = new FormData();
        fd.set("id_produk", produk.id);
        const hasil = await hapusProduk(fd);
        setHapusPending(false);
        if (hasil?.errors) setHapusError(hasil.errors[0]);
        else {
            setHapusBuka(false);
            toast?.(`Produk "${produk.nama}" dihapus.`);
            segarkan();
        }
    };

    if (edit) {
        return (
            <FormUbahProduk
                produk={produk}
                toast={toast}
                onSelesai={() => {
                    setEdit(false);
                    segarkan();
                }}
            />
        );
    }

    return (
        <li className="flex items-start gap-3 px-3 py-2 border border-hairline/40 bg-canvas text-[14px]">
            <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-baseline gap-2">
                    <span className="text-ink">{produk.nama}</span>
                    <span className="tnum text-[13px] text-ink-mute">× {produk.jumlah}</span>
                </div>
                {produk.keterangan && <p className="text-[13px] text-ink-mute mt-0.5">{produk.keterangan}</p>}
            </div>
            {bolehKelola && (
                <div className="flex gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={() => setEdit(true)}
                        className={`${KELAS_TOMBOL_KECIL} gap-1.5`}
                        aria-label={`Ubah produk ${produk.nama}`}
                    >
                        <Pencil size={13} aria-hidden />
                        Ubah
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setHapusError(null);
                            setHapusBuka(true);
                        }}
                        className={KELAS_TOMBOL_ICON_DANGER}
                        aria-label={`Hapus produk ${produk.nama}`}
                        title={`Hapus produk ${produk.nama}`}
                    >
                        <Trash2 size={15} aria-hidden />
                    </button>
                </div>
            )}
            {hapusBuka && (
                <KonfirmasiHapus
                    judul="Hapus Produk"
                    pesan={`Hapus produk "${produk.nama}" dari job order ini? Data tidak dapat dikembalikan.`}
                    onBatal={() => setHapusBuka(false)}
                    onHapus={hapus}
                    pending={hapusPending}
                    error={hapusError}
                />
            )}
        </li>
    );
}

function FormUbahProduk({ produk, onSelesai, toast }) {
    const bungkus = async (prev, formData) => {
        const hasil = await ubahProduk(prev, formData);
        if (hasil?.berhasil) {
            toast?.(hasil.pesan);
            onSelesai();
        }
        return hasil;
    };
    const [state, action, pending] = useActionState(bungkus, undefined);

    return (
        <form
            action={action}
            className="flex flex-wrap items-end gap-3 p-3 border border-hairline-input/40 bg-canvas text-[14px]"
        >
            <input type="hidden" name="id_produk" value={produk.id} />
            <div className="flex flex-col gap-1 flex-1 min-w-36">
                <label className={KELAS_LABEL} htmlFor={`ubah-nama-${produk.id}`}>
                    Nama
                </label>
                <input id={`ubah-nama-${produk.id}`} name="nama" type="text" defaultValue={produk.nama} required className={KELAS_INPUT} />
            </div>
            <div className="flex flex-col gap-1 w-28">
                <label className={KELAS_LABEL} htmlFor={`ubah-jumlah-${produk.id}`}>
                    Jumlah
                </label>
                <input
                    id={`ubah-jumlah-${produk.id}`}
                    name="jumlah"
                    type="number"
                    min="1"
                    step="any"
                    defaultValue={produk.jumlah}
                    required
                    className={KELAS_INPUT}
                />
            </div>
            <div className="flex flex-col gap-1 flex-1 min-w-36">
                <label className={KELAS_LABEL} htmlFor={`ubah-keterangan-${produk.id}`}>
                    Keterangan
                </label>
                <input
                    id={`ubah-keterangan-${produk.id}`}
                    name="keterangan"
                    type="text"
                    defaultValue={produk.keterangan ?? ""}
                    className={KELAS_INPUT}
                />
            </div>
            <button type="submit" disabled={pending} className={KELAS_TOMBOL_SEKUNDER}>
                {pending ? "..." : "Simpan"}
            </button>
            {state?.errors?.produk && <PesanGagal pesan={state.errors.produk} />}
            {state?.errors?.umum && <PesanGagal pesan={state.errors.umum} />}
        </form>
    );
}

function FormTambahProduk({ nomor, segarkan, toast }) {
    const [nama, setNama] = useState("");
    const formRef = useRef(null);

    const bungkus = async (prev, formData) => {
        const hasil = await tambahProduk(prev, formData);
        if (hasil?.berhasil) {
            segarkan();
            formRef.current?.reset();
            setNama("");
            formRef.current?.elements?.nama?.focus();
            toast?.(hasil.pesan);
        }
        return hasil;
    };
    const [state, action, pending] = useActionState(bungkus, undefined);

    return (
        <form
            id={`form-produk-${nomor}`}
            ref={formRef}
            action={action}
            className="flex flex-wrap items-end gap-3 p-3 border border-dashed border-hairline-input/40 text-[14px] bg-canvas-soft/60"
        >
            <input type="hidden" name="nomor" value={nomor} />
            <div className="flex flex-col gap-1 flex-1 min-w-40">
                <label className={KELAS_LABEL} htmlFor={`produk-nama-${nomor}`}>
                    Nama produk
                </label>
                <input
                    id={`produk-nama-${nomor}`}
                    name="nama"
                    type="text"
                    placeholder="Nama produk"
                    required
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    className={KELAS_INPUT}
                />
            </div>
            <div className="flex flex-col gap-1 w-28">
                <label className={KELAS_LABEL} htmlFor={`produk-jumlah-${nomor}`}>
                    Jumlah
                </label>
                <input
                    id={`produk-jumlah-${nomor}`}
                    name="jumlah"
                    type="number"
                    min="1"
                    step="any"
                    placeholder="1"
                    required
                    className={KELAS_INPUT}
                />
            </div>
            <div className="flex flex-col gap-1 flex-1 min-w-40">
                <label className={KELAS_LABEL} htmlFor={`produk-keterangan-${nomor}`}>
                    Keterangan
                </label>
                <input
                    id={`produk-keterangan-${nomor}`}
                    name="keterangan"
                    type="text"
                    placeholder="Opsional"
                    className={KELAS_INPUT}
                />
            </div>
            <button type="submit" disabled={pending || !nama.trim()} className={`${KELAS_TOMBOL} w-full sm:w-auto`}>
                {pending ? "..." : "+ Tambah Produk"}
            </button>
            {state?.errors?.produk && <PesanGagal pesan={state.errors.produk} />}
            {state?.errors?.umum && <PesanGagal pesan={state.errors.umum} />}
        </form>
    );
}

export function TambahJobOrder({ onTambahPelanggan }) {
    const [state, action, pending] = useActionState(bungkusTambah, undefined);

    const [daftarPel, setDaftarPel] = useState([]);
    const [q, setQ] = useState("");
    const [pilih, setPilih] = useState(null);
    const [bukaDropdown, setBukaDropdown] = useState(false);
    const comboRef = useRef(null);

    const [baris, setBaris] = useState([{ uid: 1, nama: "", jumlah: "", keterangan: "" }]);

    useEffect(() => {
        let batal = false;
        fetch("/api/pelanggan")
            .then((r) => {
                if (!r.ok) throw new Error();
                return r.json();
            })
            .then((j) => {
                if (!batal && Array.isArray(j)) setDaftarPel(j);
            })
            .catch(() => {});
        return () => {
            batal = true;
        };
    }, []);

    useEffect(() => {
        if (!bukaDropdown) return;
        const tutup = (e) => {
            if (comboRef.current && !comboRef.current.contains(e.target)) setBukaDropdown(false);
        };
        document.addEventListener("pointerdown", tutup);
        return () => document.removeEventListener("pointerdown", tutup);
    }, [bukaDropdown]);

    async function bungkusTambah(prev, formData) {
        const hasil = await tambahJobOrder(prev, formData);
        if (hasil?.berhasil) {
            document.getElementById("form-tambah-jo")?.reset();
            setPilih(null);
            setQ("");
            setBukaDropdown(false);
            setBaris([{ uid: Date.now(), nama: "", jumlah: "", keterangan: "" }]);
        }
        return hasil;
    }

    const hasilCari = daftarPel
        .filter(
            (p) =>
                !q ||
                p.nama.toLowerCase().includes(q.toLowerCase()) ||
                String(p.nomor_telepon ?? "").toLowerCase().includes(q.toLowerCase())
        )
        .slice(0, 8);

    const hariIni = new Date().toISOString().slice(0, 10);

    return (
        <form id="form-tambah-jo" action={action} className={`${KELAS_KARTU} flex flex-col gap-4 max-w-2xl`}>
            <PesanGagal pesan={state?.errors?.umum} />
            {state?.pesan && <PesanBerhasil tampil />}

            <div className="flex flex-col gap-2 relative" ref={comboRef}>
                <label className={KELAS_LABEL}>Pelanggan</label>
                <input
                    type="text"
                    value={pilih ? pilih.nama : q}
                    onChange={(e) => {
                        setPilih(null);
                        setQ(e.target.value);
                        setBukaDropdown(true);
                    }}
                    onFocus={() => setBukaDropdown(true)}
                    placeholder="Ketik untuk mencari pelanggan..."
                    className={KELAS_INPUT}
                    autoComplete="off"
                />
                <input type="hidden" name="id_pelanggan" value={pilih?.id ?? ""} />
                {bukaDropdown && !pilih && (
                    <ul className="absolute top-full left-0 right-0 z-10 mt-1 bg-canvas border border-hairline/40 max-h-56 overflow-y-auto shadow-lift-2">
                        {hasilCari.length === 0 && <li className="px-3 py-2 text-[14px] text-ink-mute">Tidak ada pelanggan yang cocok.</li>}
                        {hasilCari.map((p) => (
                            <li
                                key={p.id}
                                onClick={() => {
                                    setPilih(p);
                                    setBukaDropdown(false);
                                }}
                                className="px-3 py-2 text-[14px] hover:bg-primary/5 hover:cursor-pointer flex justify-between gap-4 border-b border-hairline/40 last:border-0"
                            >
                                <span>{p.nama}</span>
                                <span className="tnum text-ink-mute">{p.nomor_telepon || p.email || ""}</span>
                            </li>
                        ))}
                    </ul>
                )}
                <PesanGagal pesan={state?.errors?.pelanggan} />
                <button type="button" onClick={onTambahPelanggan} className="text-[13px] text-primary hover:text-primary-deep hover:underline hover:cursor-pointer self-start mt-1">
                    Pelanggan belum terdaftar? Tambah pelanggan →
                </button>
            </div>

            <div className="flex flex-wrap gap-3">
                <div className="flex flex-col gap-2">
                    <label className={KELAS_LABEL}>Nomor Job Order</label>
                    <input
                        name="nomor"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        placeholder="0001"
                        required
                        className={`${KELAS_INPUT} w-32`}
                    />
                    <p className="text-[11px] text-ink-mute">Hanya angka (contoh: 0001). Otomatis menjadi PRP/2026/X/0001 — tahun &amp; bulan romawi dari tanggal terima</p>
                    <PesanGagal pesan={state?.errors?.nomor} />
                </div>
                <div className="flex flex-col gap-2 flex-1 min-w-40">
                    <label className={KELAS_LABEL}>Tanggal Terima</label>
                    <input name="tanggal_terima" type="date" defaultValue={hariIni} required className={KELAS_INPUT} />
                    <PesanGagal pesan={state?.errors?.tanggal_terima} />
                </div>
                <div className="flex flex-col gap-2 flex-1 min-w-40">
                    <label className={KELAS_LABEL}>Tanggal Selesai</label>
                    <input name="tanggal_selesai" type="date" required className={KELAS_INPUT} />
                    <PesanGagal pesan={state?.errors?.tanggal_selesai} />
                </div>
                <div className="flex flex-col gap-2 flex-1 min-w-40">
                    <label className={KELAS_LABEL}>Nominal (Rp)</label>
                    <input
                        name="nominal"
                        type="text"
                        inputMode="numeric"
                        placeholder="150.000.000"
                        className={`${KELAS_INPUT} tnum`}
                    />
                    <p className="text-[11px] text-ink-mute">Opsional — kosongkan jika belum ada, tersimpan sebagai null</p>
                    <PesanGagal pesan={state?.errors?.nominal} />
                </div>
            </div>

            <div className="flex flex-col gap-2">
                <label className={KELAS_LABEL}>Produk</label>
                <PesanGagal pesan={state?.errors?.produk} />
                {baris.map((b, i) => (
                    <div key={b.uid} className="flex flex-wrap items-end gap-2 p-3 border border-hairline/40 bg-canvas-soft">
                        <div className="flex flex-col gap-2 flex-1 min-w-40">
                            <label className={KELAS_LABEL}>Nama produk {i + 1}</label>
                            <input
                                name="produk_nama"
                                type="text"
                                value={b.nama}
                                required
                                onChange={(e) => setBaris(baris.map((x) => (x.uid === b.uid ? { ...x, nama: e.target.value } : x)))}
                                className={KELAS_INPUT}
                            />
                        </div>
                        <div className="flex flex-col gap-2 w-28">
                            <label className={KELAS_LABEL}>Jumlah</label>
                            <input
                                name="produk_jumlah"
                                type="number"
                                min="0"
                                step="any"
                                value={b.jumlah}
                                required
                                onChange={(e) => setBaris(baris.map((x) => (x.uid === b.uid ? { ...x, jumlah: e.target.value } : x)))}
                                className={KELAS_INPUT}
                            />
                        </div>
                        <div className="flex flex-col gap-2 flex-1 min-w-40">
                            <label className={KELAS_LABEL}>Keterangan</label>
                            <input
                                name="produk_keterangan"
                                type="text"
                                value={b.keterangan}
                                onChange={(e) => setBaris(baris.map((x) => (x.uid === b.uid ? { ...x, keterangan: e.target.value } : x)))}
                                className={KELAS_INPUT}
                            />
                        </div>
                        {baris.length > 1 && (
                            <button
                                type="button"
                                onClick={() => setBaris(baris.filter((x) => x.uid !== b.uid))}
                                className={KELAS_TOMBOL_DANGER}
                            >
                                Hapus
                            </button>
                        )}
                    </div>
                ))}
                <button
                    type="button"
                    onClick={() => setBaris([...baris, { uid: Date.now(), nama: "", jumlah: "", keterangan: "" }])}
                    className={`${KELAS_TOMBOL_KECIL} self-start`}
                >
                    + Tambah Produk
                </button>
            </div>

            <button type="submit" disabled={pending} className={`${KELAS_TOMBOL} self-start`}>
                {pending ? "Menyimpan..." : "Simpan Job Order"}
            </button>
        </form>
    );
}
