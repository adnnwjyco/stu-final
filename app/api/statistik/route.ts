import { NextResponse } from "next/server";
import { verifySession } from "@/lib/dal";
import { getStatistik, getPerkembanganNominal, type PerkembanganNominal } from "@/lib/data";
import { bolehAksi, type Divisi } from "@/lib/akses";

export async function GET() {
    let divisi: Divisi;
    try {
        const user = await verifySession();
        divisi = user.divisi;
    } catch {
        return NextResponse.json({ error: "Tidak terautentikasi" }, { status: 401 });
    }

    const semua = bolehAksi(divisi, "lihat_semua_job_order");

    try {
        const statistik = await getStatistik(semua ? undefined : divisi);
        const perkembangan: PerkembanganNominal | null = bolehAksi(divisi, "lihat_perkembangan_nominal")
            ? await getPerkembanganNominal()
            : null;
        return NextResponse.json({ ...statistik, perkembangan });
    } catch (err) {
        console.error("Gagal memuat statistik:", err);
        return NextResponse.json({ error: "Gagal memuat data" }, { status: 500 });
    }
}
