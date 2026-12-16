"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Calendar, CalendarDays } from "lucide-react";
import { formatRupiah, Kosong } from "./util";

const NAMA_BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/** Nilai besar → singkat: "12,5 jt", "1,2 M" (tick sumbu & kartu ringkas) */
function formatRingkas(n) {
    const abs = Math.abs(n);
    if (abs >= 1e9) return `${(n / 1e9).toLocaleString("id-ID", { maximumFractionDigits: 1 })} M`;
    if (abs >= 1e6) return `${(n / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt`;
    if (abs >= 1e3) return `${(n / 1e3).toLocaleString("id-ID", { maximumFractionDigits: 0 })} rb`;
    return n.toLocaleString("id-ID");
}

function labelPeriode(periode) {
    if (periode.length === 4) return periode;
    const [tahun, idx] = periode.split("-");
    return `${NAMA_BULAN[Number(idx) - 1] ?? idx} ${tahun}`;
}

/** Bulan kosong di tahun terpilih diisi nol supaya sumbu X selalu 12 bulan penuh */
function isiBulanan(bulanan, tahun) {
    const peta = new Map(bulanan.map((b) => [b.periode, b]));
    return Array.from({ length: 12 }, (_, i) => {
        const kunci = `${tahun}-${String(i + 1).padStart(2, "0")}`;
        return peta.get(kunci) ?? { periode: kunci, total: 0, jumlah: 0, tanpaNominal: 0 };
    });
}

function Kartu({ label, nilai, sub }) {
    return (
        <div className="bg-canvas border border-hairline/40 p-4 flex flex-col gap-1 shadow-lift-1">
            <span className="text-[13px] font-normal tracking-[-0.39px] text-ink-mute">{label}</span>
            <span className="tnum text-[26px] font-light leading-[1.12] tracking-[-0.26px] text-ink">{nilai}</span>
            {sub && <span className="tnum text-[13px] tracking-[-0.39px] text-ink-mute">{sub}</span>}
        </div>
    );
}

function TooltipNominal({ active, payload }) {
    if (!active || !payload?.length) return null;
    const d = payload[0].payload;
    return (
        <div className="bg-canvas border border-hairline/40 px-3 py-2 text-[13px] shadow-lift-2">
            <p className="font-normal text-ink">{labelPeriode(d.periode)}</p>
            <p className="tnum text-ink-mute mt-0.5">{formatRupiah(d.total)}</p>
            <p className="tnum text-ink-mute">{d.jumlah} job order ber-nominal</p>
        </div>
    );
}

function GrafikNominal({ data }) {
    return (
        <div className="bg-canvas border border-hairline/40 p-4 shadow-lift-1" style={{ height: 320 }}>
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1d5257" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#1d5257", fontWeight: 300 }} tickLine={false} axisLine={{ stroke: "#1d5257" }} interval="preserveStartEnd" />
                    <YAxis tickFormatter={formatRingkas} tick={{ fontSize: 11, fill: "#1d5257", fontWeight: 300 }} tickLine={false} axisLine={false} width={56} />
                    <Tooltip content={<TooltipNominal />} cursor={{ fill: "#ffffff" }} />
                    <Bar dataKey="total" name="Nominal" fill="#1d5257" maxBarSize={48} radius={[4, 4, 0, 0]} />
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
}

function PeriodeToggle({ tampilan, onGanti }) {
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
        <div className="inline-flex items-center gap-1 p-1 bg-canvas-soft border border-hairline/40" role="group" aria-label="Periode perkembangan nominal">
            {tombol("bulanan", "Bulanan", CalendarDays)}
            {tombol("tahunan", "Tahunan", Calendar)}
        </div>
    );
}

export default function PerkembanganNominal({ data }) {
    const [tampilan, setTampilan] = useState("bulanan");
    const [tahunDipilih, setTahunDipilih] = useState(null);

    const tahunTersedia = data.tahunan.map((t) => t.periode);
    const tahunAktif = tahunDipilih && tahunTersedia.includes(tahunDipilih) ? tahunDipilih : tahunTersedia[tahunTersedia.length - 1];

    const adaNominal = data.tahunan.some((t) => t.jumlah > 0);
    if (!adaNominal) return <Kosong pesan="Belum ada job order yang mengisi nominal." />;

    const barisTahun = data.tahunan.find((t) => t.periode === tahunAktif) ?? { total: 0, jumlah: 0, tanpaNominal: 0 };

    let kartu;
    let grafik;
    if (tampilan === "bulanan") {
        const rataPerJo = barisTahun.jumlah > 0 ? barisTahun.total / barisTahun.jumlah : 0;
        kartu = [
            { label: `Total Nominal ${tahunAktif}`, nilai: `Rp ${formatRingkas(barisTahun.total)}`, sub: formatRupiah(barisTahun.total) },
            { label: "Rata-rata per JO", nilai: `Rp ${formatRingkas(rataPerJo)}`, sub: `per job order di ${tahunAktif}` },
            { label: "JO Ber-nominal", nilai: barisTahun.jumlah, sub: `dari ${barisTahun.jumlah + barisTahun.tanpaNominal} JO` },
            { label: "JO Tanpa Nominal", nilai: barisTahun.tanpaNominal, sub: `dari ${barisTahun.jumlah + barisTahun.tanpaNominal} JO` },
        ];
        grafik = isiBulanan(data.bulanan, tahunAktif).map((b) => ({ ...b, label: NAMA_BULAN[Number(b.periode.slice(5)) - 1] }));
    } else {
        const total = data.tahunan.reduce((a, t) => a + t.total, 0);
        const jumlah = data.tahunan.reduce((a, t) => a + t.jumlah, 0);
        const tanpa = data.tahunan.reduce((a, t) => a + t.tanpaNominal, 0);
        const tertinggi = data.tahunan.reduce((a, t) => (t.total > a.total ? t : a), data.tahunan[0]);
        kartu = [
            { label: "Total Nominal", nilai: `Rp ${formatRingkas(total)}`, sub: formatRupiah(total) },
            { label: "Rata-rata per Tahun", nilai: `Rp ${formatRingkas(total / data.tahunan.length)}`, sub: `dari ${data.tahunan.length} tahun` },
            { label: "Tahun Tertinggi", nilai: `Rp ${formatRingkas(tertinggi.total)}`, sub: `Tahun ${tertinggi.periode}` },
            { label: "JO Tanpa Nominal", nilai: tanpa, sub: `dari ${jumlah + tanpa} JO` },
        ];
        grafik = data.tahunan.map((t) => ({ ...t, label: t.periode }));
    }

    return (
        <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-[13px] font-normal uppercase tracking-[0.1px] text-ink-mute">
                    Perkembangan Nominal <span className="text-hairline-input">(berdasarkan tanggal terima)</span>
                </h2>
                <div className="flex items-center gap-2">
                    {tampilan === "bulanan" && (
                        <select
                            aria-label="Pilih tahun"
                            value={tahunAktif}
                            onChange={(e) => setTahunDipilih(e.target.value)}
                            className="px-3 py-1 text-[13px] text-ink bg-canvas border border-hairline-input hover:cursor-pointer focus:outline-none focus:border-primary transition-colors duration-200"
                        >
                            {tahunTersedia.map((t) => (
                                <option key={t} value={t}>
                                    {t}
                                </option>
                            ))}
                        </select>
                    )}
                    <PeriodeToggle tampilan={tampilan} onGanti={setTampilan} />
                </div>
            </div>

            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {kartu.map((k) => (
                    <Kartu key={k.label} {...k} />
                ))}
            </div>

            <GrafikNominal data={grafik} />
        </div>
    );
}
