"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";

const DURASI_TAMPIL = 3500;
const DURASI_KELUAR = 200;

export function useToast() {
    const [daftar, setDaftar] = useState([]);
    const penghitung = useRef(0);
    const timers = useRef([]);

    useEffect(() => {
        const ts = timers.current;
        return () => ts.forEach((t) => clearTimeout(t));
    }, []);

    const toast = useCallback((pesan, jenis = "sukses") => {
        if (!pesan) return;
        const id = ++penghitung.current;
        setDaftar((d) => [...d, { id, pesan, jenis, keluar: false }]);
        timers.current.push(
            setTimeout(() => {
                setDaftar((d) => d.map((t) => (t.id === id ? { ...t, keluar: true } : t)));
                timers.current.push(setTimeout(() => setDaftar((d) => d.filter((t) => t.id !== id)), DURASI_KELUAR));
            }, DURASI_TAMPIL)
        );
    }, []);

    const tumpukan = daftar.length > 0 ? <ToastStack daftar={daftar} /> : null;

    return { toast, tumpukan };
}

function ToastStack({ daftar }) {
    return (
        <div
            className="fixed top-4 left-1/2 -translate-x-1/2 z-[60] flex flex-col items-center gap-2 w-full max-w-md px-4 pointer-events-none"
            role="status"
            aria-live="polite"
        >
            {daftar.map((t) => (
                <div
                    key={t.id}
                    className={`pointer-events-auto w-full overflow-hidden rounded-lg border bg-canvas shadow-lift-2 transition-all duration-200 ${
                        t.keluar ? "-translate-y-2 opacity-0" : "translate-y-0 opacity-100"
                    } ${t.jenis === "gagal" ? "border-rose-200" : "border-hairline"}`}
                >
                    <div className="flex items-center gap-3 px-4 py-3">
                        {t.jenis === "gagal" ? (
                            <XCircle size={18} className="text-ruby shrink-0" aria-hidden />
                        ) : (
                            <CheckCircle2 size={18} className="text-emerald-600 shrink-0" aria-hidden />
                        )}
                        <p className="text-[14px] text-ink flex-1 min-w-0">{t.pesan}</p>
                    </div>
                    <div className="h-0.5 bg-hairline">
                        <div
                            className={`h-full origin-left animate-[toast-bar_3500ms_linear_forwards] ${
                                t.jenis === "gagal" ? "bg-ruby" : "bg-primary"
                            }`}
                        />
                    </div>
                </div>
            ))}
        </div>
    );
}
