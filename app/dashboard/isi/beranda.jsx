"use client";

import { useEffect, useState } from "react";
import { LABEL_DIVISI, bolehAksi } from "@/lib/akses";
import { useUser } from "../user-provider";
import { BadgeStatus, ProgressBar, formatTanggal, Kosong, Memuat } from "./util";
import GrafikBulanan from "./grafik-bulanan";
import PerkembanganNominal from "./perkembangan";

function Kartu({ label, nilai }) {
    return (
        <div className="bg-canvas border border-hairline/40 p-4 flex flex-col gap-1 shadow-lift-1">
            <span className="text-[13px] font-normal tracking-[-0.39px] text-ink-mute">{label}</span>
            <span className="tnum text-[26px] font-light leading-[1.12] tracking-[-0.26px] text-ink">{nilai}</span>
        </div>
    );
}

export default function Beranda() {
    const user = useUser();
    const [statistik, setStatistik] = useState(null);
    const [terakhir, setTerakhir] = useState([]);
    const [gagal, setGagal] = useState(false);

    useEffect(() => {
        let batal = false;
        Promise.all([
            fetch("/api/statistik").then((r) => {
                if (!r.ok) throw new Error();
                return r.json();
            }),
            fetch("/api/job-orders").then((r) => {
                if (!r.ok) throw new Error();
                return r.json();
            }),
        ])
            .then(([s, j]) => {
                if (batal) return;
                setStatistik(s);
                setTerakhir(Array.isArray(j) ? j.slice(0, 5) : []);
            })
            .catch(() => {
                if (!batal) setGagal(true);
            });
        return () => {
            batal = true;
        };
    }, []);

    if (gagal) return <p className="text-[14px] text-primary">Gagal memuat data. Muat ulang halaman.</p>;
    if (!statistik) return <Memuat />;

    const lingkupDivisi = statistik.lingkup === "divisi";

    return (
        <div className="flex flex-col gap-6">
            <div className={`grid grid-cols-2 gap-4 ${lingkupDivisi ? "lg:grid-cols-4" : "sm:grid-cols-3 lg:grid-cols-5"}`}>
                {lingkupDivisi ? (
                    <>
                        <Kartu label={`JO di Divisi ${LABEL_DIVISI[statistik.divisi] ?? ""}`} nilai={statistik.totalJob} />
                        <Kartu label="Pending" nilai={statistik.pending} />
                        <Kartu label="Proses" nilai={statistik.proses} />
                    </>
                ) : (
                    <>
                        <Kartu label="Job Order" nilai={statistik.totalJob} />
                        <Kartu label="Pending" nilai={statistik.pending} />
                        <Kartu label="Proses" nilai={statistik.proses} />
                        <Kartu label="Pelanggan" nilai={statistik.totalPelanggan} />
                    </>
                )}
                <Kartu label="Selesai" nilai={statistik.selesai} />
            </div>

            <div className="flex flex-col gap-2">
                <h2 className="text-[13px] font-normal uppercase tracking-[0.1px] text-ink-mute">
                    Rangkuman Bulanan Job Order{lingkupDivisi ? ` di Divisi ${LABEL_DIVISI[statistik.divisi] ?? ""}` : ""}{" "}
                    <span className="text-hairline-input">(berdasarkan tanggal terima)</span>
                </h2>
                <GrafikBulanan data={statistik.bulanan ?? []} />
            </div>

            {bolehAksi(user.divisi, "lihat_perkembangan_nominal") && statistik.perkembangan && (
                <PerkembanganNominal data={statistik.perkembangan} />
            )}

            <div className="flex flex-col gap-2">
                <h2 className="text-[13px] font-normal uppercase tracking-[0.1px] text-ink-mute">
                    {lingkupDivisi ? "Job Order Terakhir di Divisi Saya" : "Job Order Terakhir"}
                </h2>
                {terakhir.length === 0 ? (
                    <Kosong pesan="Belum ada job order." />
                ) : (
                    <div className="overflow-x-auto bg-canvas border border-hairline/40 shadow-lift-1">
                        <table className="w-full text-[14px] tnum">
                            <thead>
                                <tr className="text-left text-ink-mute bg-canvas-soft border-b border-hairline/40">
                                    <th className="px-3 py-2 font-normal text-[11px] uppercase tracking-[0.1px]">Nomor</th>
                                    <th className="px-3 py-2 font-normal text-[11px] uppercase tracking-[0.1px]">Pelanggan</th>
                                    <th className="px-3 py-2 font-normal text-[11px] uppercase tracking-[0.1px]">Tenggat</th>
                                    {!lingkupDivisi && <th className="px-3 py-2 font-normal text-[11px] uppercase tracking-[0.1px]">Divisi</th>}
                                    <th className="px-3 py-2 font-normal text-[11px] uppercase tracking-[0.1px]">Persentase</th>
                                    <th className="px-3 py-2 font-normal text-[11px] uppercase tracking-[0.1px]">Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {terakhir.map((jo) => (
                                    <tr key={jo.nomor} className="border-b border-hairline/40 last:border-0 hover:bg-primary/5 transition-colors duration-200">
                                        <td className="px-3 py-2 tnum text-[13px] text-ink-secondary whitespace-nowrap">{jo.nomor}</td>
                                        <td className="px-3 py-2 ">{jo.nama_pelanggan}</td>
                                        <td className="px-3 py-2 tnum whitespace-nowrap text-ink-mute">{formatTanggal(jo.tanggal_selesai)}</td>
                                        {!lingkupDivisi && (
                                            <td className="px-3 py-2 whitespace-nowrap text-[13px]">
                                                {jo.divisi_pengerjaan ? LABEL_DIVISI[jo.divisi_pengerjaan] : <span className="text-ink-mute">-</span>}
                                            </td>
                                        )}
                                        <td className="px-3 py-2 ">
                                            <ProgressBar persentase={jo.persentase} />
                                        </td>
                                        <td className="px-3 py-2 ">
                                            <BadgeStatus status={jo.status} />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
