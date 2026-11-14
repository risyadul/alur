import {
  addDays,
  dayNumber,
  type PlanningData,
  type PlanningMilestone,
  type PlanningTask,
  type ScenarioId,
  type TaskDates,
} from "./planning";

export const SCENARIOS = {
  march: {
    label: "27 Maret 2027",
    targetDate: "2027-03-27",
    ranges: [
      ["2026-11-09", "2026-12-13"],
      ["2026-11-09", "2027-01-31"],
      ["2026-12-14", "2027-02-28"],
      ["2027-02-01", "2027-03-27"],
    ],
  },
  may: {
    label: "22 Mei 2027",
    targetDate: "2027-05-22",
    ranges: [
      ["2026-11-09", "2026-12-27"],
      ["2026-11-09", "2027-02-28"],
      ["2027-01-04", "2027-03-28"],
      ["2027-03-01", "2027-05-22"],
    ],
  },
} as const;

const MILESTONES = [
  [
    "Persiapan awal",
    "Pertemuan dan pemahaman lingkungan keluarga, konsultasi kesehatan, serta diskusi Buku Mahkota Pengantin.",
    "Pertemuan keluarga, tinjauan kesehatan, dan diskusi bacaan selesai atau memiliki tindak lanjut yang disepakati.",
  ],
  [
    "Persiapan acara pernikahan",
    "Rencana khitbah, walimah, anggaran, vendor, dan persiapan administrasi akad.",
    "Pasangan dan keluarga menyepakati tanggal sebelum komitmen vendor yang tidak dapat dibatalkan; rencana acara dan administrasi ditinjau.",
  ],
  [
    "Kesiapan & keselarasan",
    "Simulasi keuangan rumah tangga, topik yang belum jelas, rencana anak, dan konseling pranikah.",
    "Topik hubungan, keuangan, dan konseling yang kritis memiliki keputusan atau tindak lanjut.",
  ],
  [
    "Finalisasi & pelaksanaan",
    "Verifikasi dokumen, vendor, pembagian tanggung jawab, logistik, akad, dan walimah.",
    "Dokumen akad, vendor, penanggung jawab, serta rencana cadangan telah diverifikasi.",
  ],
];

export function createBlankPlanning(targetDate: string): PlanningData {
  return { schemaVersion: 1, targetDate, milestones: [], tasks: [] };
}
export function createWeddingPlanning(
  scenarioId: ScenarioId = "may",
): PlanningData {
  const milestones: PlanningMilestone[] = MILESTONES.map(
    ([name, description, dod], i) => ({
      id: `M${i + 1}`,
      templateKey: `M${i + 1}` as PlanningMilestone["templateKey"],
      name,
      description,
      definitionOfDone: [dod],
      startDate: SCENARIOS[scenarioId].ranges[i][0],
      endDate: SCENARIOS[scenarioId].ranges[i][1],
    }),
  );
  const tasks: PlanningTask[] = [];
  function task(
    id: string,
    title: string,
    milestoneIds: string[],
    dates: { march: TaskDates; may: TaskDates },
    expectedOutput: string,
    dependencies: string[] = [],
  ) {
    tasks.push({
      id,
      title,
      milestoneIds,
      priority:
        dependencies.length || milestoneIds.includes("M4") ? "P0" : "P1",
      status: "todo",
      dependencies,
      expectedOutput,
      ...dates[scenarioId],
      scenarioDates: dates,
    });
  }
  const shared = [
    [
      "Sepakati target sementara",
      "M2",
      "Tracker persiapan dan target sementara",
    ],
    ["Koordinasikan pertemuan keluarga", "M1", "Jadwal pertemuan keluarga"],
    ["Mulai Buku Mahkota Pengantin", "M1", "Catatan bacaan dan bahan diskusi"],
    ["Riset tempat dan anggaran", "M2", "Daftar tempat dan estimasi awal"],
    ["Siapkan agenda pertemuan", "M1", "Agenda dan pertanyaan keluarga"],
    [
      "Petakan peserta dan lingkungan keluarga",
      "M1",
      "Daftar peserta dan konteks keluarga",
    ],
    ["Atur konsultasi kesehatan", "M1", "Usulan jadwal konsultasi"],
    ["Perkirakan jumlah tamu", "M2", "Estimasi tamu dan anggaran"],
    [
      "Adakan pertemuan keluarga bila memungkinkan",
      "M1",
      "Notulen dan tindak lanjut",
    ],
    [
      "Catat harapan masing-masing keluarga",
      "M1",
      "Daftar harapan dan kesepakatan",
    ],
    ["Diskusikan rencana khitbah", "M2", "Opsi khitbah untuk dikonfirmasi"],
    ["Bandingkan pilihan tempat", "M2", "Daftar pendek vendor"],
    [
      "Pemeriksaan kesehatan sesuai saran klinis",
      "M1",
      "Catatan tindak lanjut kesehatan",
    ],
    ["Diskusikan bacaan bersama", "M1", "Kesimpulan diskusi buku"],
    ["Susun konsep walimah", "M2", "Konsep acara"],
    [
      "Konfirmasi persyaratan KUA",
      "M2",
      "Daftar persyaratan yang dikonfirmasi langsung",
    ],
  ];
  shared.forEach(([title, milestone, output], i) => {
    const startDate = addDays("2026-11-09", Math.floor(i / 4) * 7);
    const dates = { startDate, dueDate: addDays(startDate, 6) };
    task(
      `shared-${i + 1}`,
      title,
      [milestone],
      { march: dates, may: dates },
      output,
    );
  });
  // Later weeks are proposed follow-ups derived from milestone scopes; never appointments.
  const followups = [
    ["M1", "Tinjau kesiapan keluarga", "Keputusan gate kesiapan keluarga", 1],
    [
      "M2",
      "Sepakati tanggal bersama keluarga",
      "Tanggal disepakati sebelum komitmen vendor",
      0.65,
    ],
    [
      "M2",
      "Tetapkan anggaran dan pembagian biaya",
      "Anggaran dan penanggung jawab",
      0.7,
    ],
    [
      "M2",
      "Konfirmasi khitbah bila sudah siap",
      "Keputusan keluarga dan tindak lanjut khitbah",
      0.75,
    ],
    [
      "M2",
      "Tinjau persiapan acara dan administrasi",
      "Hasil review persiapan acara",
      1,
    ],
    [
      "M3",
      "Simulasikan keuangan rumah tangga",
      "Simulasi pemasukan, pengeluaran, dan dana darurat",
      0.25,
    ],
    [
      "M3",
      "Bahas topik yang belum jelas",
      "Keputusan dan daftar tindak lanjut",
      0.45,
    ],
    [
      "M3",
      "Diskusikan rencana anak dan pengasuhan",
      "Kesepakatan untuk ditinjau bersama",
      0.6,
    ],
    [
      "M3",
      "Ikuti konseling pranikah",
      "Catatan dan tindak lanjut konseling",
      0.8,
    ],
    [
      "M3",
      "Tinjau kesiapan pernikahan",
      "Keputusan gate kesiapan pernikahan",
      1,
    ],
    [
      "M4",
      "Verifikasi dokumen akad",
      "Dokumen diverifikasi dengan pihak terkait",
      0.35,
    ],
    [
      "M4",
      "Konfirmasi vendor dan logistik",
      "Konfirmasi vendor dan jadwal acara",
      0.55,
    ],
    [
      "M4",
      "Bagikan tanggung jawab dan rencana cadangan",
      "Daftar PIC, kontak, dan kontingensi",
      0.75,
    ],
    ["M4", "Tinjau kesiapan operasional", "Keputusan gate operasional", 0.9],
    ["M4", "Pelaksanaan akad dan walimah", "Pelaksanaan sesuai kesepakatan", 1],
  ] as const;
  followups.forEach(([mid, title, output, ratio], i) => {
    const index = Number(mid.slice(1)) - 1;
    function dates(s: ScenarioId): TaskDates {
      const [from, to] = SCENARIOS[s].ranges[index];
      const dueDate = addDays(
        from,
        Math.round((dayNumber(to) - dayNumber(from)) * ratio),
      );
      return {
        startDate: addDays(
          dueDate,
          -Math.min(6, dayNumber(dueDate) - dayNumber(from)),
        ),
        dueDate,
      };
    }
    const deps =
      i === 0
        ? ["shared-9", "shared-13", "shared-14"]
        : i === 3
          ? ["followup-2"]
          : i === 9
            ? ["followup-6", "followup-7", "followup-8", "followup-9"]
            : i === 13
              ? ["followup-11", "followup-12", "followup-13"]
              : i === 14
                ? ["followup-14"]
                : [];
    task(
      `followup-${i + 1}`,
      title,
      [mid],
      { march: dates("march"), may: dates("may") },
      output,
      deps,
    );
  });
  return {
    schemaVersion: 1,
    templateId: "wedding",
    scenarioId,
    targetDate: SCENARIOS[scenarioId].targetDate,
    milestones,
    tasks,
  };
}

/** Date overrides preserve task identities, completion, owners, notes and dependencies. */
export function proposeScenario(
  plan: PlanningData,
  scenarioId: ScenarioId,
): PlanningData {
  if (plan.templateId !== "wedding") return plan;
  const milestones = plan.milestones.map((m) => {
    if (!m.templateKey) return m;
    const [startDate, endDate] =
      SCENARIOS[scenarioId].ranges[Number(m.templateKey.slice(1)) - 1];
    return { ...m, startDate, endDate };
  });
  return {
    ...plan,
    scenarioId,
    targetDate: SCENARIOS[scenarioId].targetDate,
    milestones,
    tasks: plan.tasks.map((task) => {
      const dates = task.scenarioDates?.[scenarioId];
      if (!dates) return task;
      const next = { ...task, ...dates };
      if (!dates.startDate) delete next.startDate;
      return next;
    }),
  };
}
