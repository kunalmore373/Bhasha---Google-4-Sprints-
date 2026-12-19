import type { ChecklistField, DemoFormSpec, LanguageCode } from "./types";

export function buildOfflineFallbackFields(
  activeDemo: DemoFormSpec | undefined,
  language: LanguageCode,
): ChecklistField[] {
  const defaultGuidance =
    language === "mr"
      ? "मोठ्या इंग्रजी अक्षरांत (CAPITAL LETTERS) बॉक्सच्या आत स्वच्छ लिहा."
      : language === "hi"
        ? "बड़े अंग्रेज़ी अक्षरों (CAPITAL LETTERS) में बॉक्स के अंदर साफ़ लिखें।"
        : "Write neatly in CAPITAL BLOCK LETTERS strictly inside the printed box.";

  if (activeDemo?.defaultUserValues) {
    return Object.entries(activeDemo.defaultUserValues).map(([key, val], idx) => ({
      label: `${idx + 1}. ${key.replace(/([A-Z])/g, " $1").toUpperCase()}`,
      suggestedValue: val,
      guidance: defaultGuidance,
    }));
  }

  return [
    {
      label: "1. APPLICANT FULL NAME",
      suggestedValue: "",
      guidance: defaultGuidance,
      warning: "Match exact spelling on Aadhaar / Passbook (no initials)",
    },
    {
      label: "2. ADDRESS & POSTAL PIN CODE",
      suggestedValue: "",
      guidance: defaultGuidance,
    },
    {
      label: "3. APPLICANT SIGNATURE / THUMBPRINT",
      suggestedValue: "",
      guidance:
        language === "mr"
          ? "फक्त दिलेल्या चौकटीतच सही करा; रेषेच्या बाहेर जाऊ देऊ नका."
          : language === "hi"
            ? "केवल निर्धारित बॉक्स के अंदर ही हस्ताक्षर करें।"
            : "Sign strictly inside the designated signature box without touching borders.",
    },
  ];
}

export const DEMO_FORMS: DemoFormSpec[] = [
  {
    id: "predatory-loan",
    badge: "HIGH RISK TRAP DEMO",
    title: "Shree Ganesh Micro-Finance – Personal Loan Agreement",
    subtitle: "Contains hidden 36% penal fee, pre-checked ECS auto-debit & bundled insurance",
    expectedTrapSummary:
      "Hidden 36% penal late interest, pre-checked ECS auto-debit consent, and mandatory ₹4,500 Credit Shield insurance.",
    defaultUserValues: {
      applicantName: "RAMESH SHANKAR PATIL",
      villageCity: "BARAMATI, PUNE 413102",
      loanAmount: "₹50,000",
      nomineeName: "SUNITA RAMESH PATIL (WIFE)",
    },
  },
  {
    id: "ladki-bahin",
    badge: "GOVT SCHEME FORM",
    title: "Mukhyamantri Majhi Ladki Bahin Yojana – Application Form",
    subtitle: "Maharashtra State Welfare Scheme • ₹1,500/month DBT Application",
    expectedTrapSummary:
      "Official fee is ₹0 (Free at Setu / Anganwadi). Requires Aadhaar-seeded bank account & signature inside box.",
    defaultUserValues: {
      applicantName: "SUNITA RAMESH PATIL",
      districtTaluka: "PUNE / HAVELI",
      annualIncome: "₹1,20,000 (ORANGE RATION CARD)",
      bankIfsc: "SBIN0000454 (AADHAAR LINKED)",
    },
  },
  {
    id: "bank-kyc",
    badge: "BANKING FORM",
    title: "State Bank Re-KYC & Nominee Updation Form",
    subtitle: "Formal English banking jargon (CKYC, Indemnity, Auto-Sweep)",
    expectedTrapSummary:
      "Requires passport photo, signature strictly inside black box, and watch out for optional Auto-Sweep consent checkbox.",
    defaultUserValues: {
      accountHolderName: "RAMESH SHANKAR PATIL",
      branchName: "FC ROAD, PUNE",
      kycDocType: "AADHAAR + PAN CARD",
      nomineeName: "SUNITA PATIL (SPOUSE)",
    },
  },
];

export function renderDemoFormToCanvas(canvas: HTMLCanvasElement, formId: string): void {
  const W = 900;
  const H = 1220;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.fillStyle = "#FCFBF7";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, W - 48, H - 48);

  const drawFieldRow = (y: number, label: string, sublabel: string, boxHeight = 46, boxX = 290) => {
    ctx.fillStyle = "#0F172A";
    ctx.font = "bold 19px Arial, sans-serif";
    ctx.fillText(label, 52, y + 26);
    if (sublabel) {
      ctx.fillStyle = "#475569";
      ctx.font = "13px Arial, sans-serif";
      ctx.fillText(sublabel, 52, y + 44);
    }
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(boxX, y, W - boxX - 52, boxHeight);
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.8;
    ctx.strokeRect(boxX, y, W - boxX - 52, boxHeight);
  };

  if (formId === "predatory-loan") {
    ctx.fillStyle = "#1E293B";
    ctx.fillRect(24, 24, W - 48, 108);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 28px Georgia, serif";
    ctx.fillText("SHREE GANESH QUICK-CREDIT FINANCE LTD.", 52, 72);
    ctx.font = "16px Arial, sans-serif";
    ctx.fillStyle = "#FDE68A";
    ctx.fillText("FORM L-42: PERSONAL LOAN & HYPOTHECATION AGREEMENT (USE BLOCK LETTERS)", 52, 106);

    ctx.fillStyle = "#DC2626";
    ctx.font = "bold 15px Arial, sans-serif";
    ctx.fillText("APPLICATION NO: SGF/2026/MH-88412", 52, 162);
    ctx.fillStyle = "#334155";
    ctx.fillText("DATE: ____ / ____ / 2026", 610, 162);

    drawFieldRow(190, "1. APPLICANT FULL NAME*", "(As per Bank Passbook – No Initials)");
    drawFieldRow(262, "2. VILLAGE / CITY & PIN*", "(Permanent Residential Address)");
    drawFieldRow(334, "3. LOAN AMOUNT (INR)*", "(Sanctioned Principal Amount)");
    drawFieldRow(406, "4. NOMINEE & RELATION*", "(Legal Heir / Indemnifier)");
    drawFieldRow(478, "5. BANK ACCOUNT & IFSC*", "(For Disbursement & Repayment)");

    ctx.fillStyle = "#FEF2F2";
    ctx.fillRect(48, 558, W - 96, 330);
    ctx.strokeStyle = "#991B1B";
    ctx.lineWidth = 2;
    ctx.strokeRect(48, 558, W - 96, 330);

    ctx.fillStyle = "#7F1D1D";
    ctx.font = "bold 20px Arial, sans-serif";
    ctx.fillText("TERMS, INDEMNITY & STANDING INSTRUCTIONS (READ CAREFULLY)", 68, 592);

    ctx.fillStyle = "#1E293B";
    ctx.font = "16px Arial, sans-serif";
    const clauses = [
      "• CLAUSE 11 (Processing Fee): Non-refundable processing & documentation fee of 8.5% deducted upfront.",
      "• CLAUSE 14 (Penal Interest): Late EMI attracts 36% PER ANNUM penal interest + ₹950 bounce penalty.",
      "• CLAUSE 18 (Hypothecation): Borrower hypothecates household/farm assets as collateral until closure.",
      "• CLAUSE 22 (Pre-Closure Penalty): 7% foreclosure charge if repaid early before 24 months.",
    ];
    clauses.forEach((line, i) => ctx.fillText(line, 68, 632 + i * 36));

    ctx.strokeStyle = "#0F172A";
    ctx.lineWidth = 2;
    ctx.strokeRect(68, 774, 22, 22);
    ctx.fillStyle = "#0F172A";
    ctx.font = "bold 20px Arial, sans-serif";
    ctx.fillText("✓", 72, 792);
    ctx.font = "bold 16px Arial, sans-serif";
    ctx.fillText("AUTO-DEBIT ECS MANDATE: I authorize automatic NACH bank debit without prior notice.", 102, 791);

    ctx.strokeRect(68, 816, 22, 22);
    ctx.fillText("✓", 72, 834);
    ctx.fillText("BUNDLED INSURANCE ADD-ON: Add ₹4,500 Credit Shield Insurance premium to my loan.", 102, 833);

    ctx.fillStyle = "#475569";
    ctx.font = "italic 14px Arial, sans-serif";
    ctx.fillText("*Note: Borrower must attach 2 blank undated security cheques and sign across ₹100 Revenue Stamp.", 68, 870);

    ctx.strokeStyle = "#0F172A";
    ctx.lineWidth = 2;
    ctx.strokeRect(52, 926, 360, 170);
    ctx.fillStyle = "#0F172A";
    ctx.font = "bold 16px Arial, sans-serif";
    ctx.fillText("APPLICANT SIGNATURE / THUMBPRINT", 78, 1082);
    ctx.font = "13px Arial, sans-serif";
    ctx.fillStyle = "#64748B";
    ctx.fillText("(Sign strictly inside this box)", 132, 956);

    ctx.strokeRect(450, 926, 170, 170);
    ctx.fillStyle = "#991B1B";
    ctx.font = "bold 15px Arial, sans-serif";
    ctx.fillText("AFFIX ₹100", 492, 995);
    ctx.fillText("REVENUE STAMP", 470, 1018);
    ctx.fillText("& SIGN ACROSS", 476, 1041);

    ctx.strokeRect(654, 926, 194, 170);
    ctx.fillStyle = "#0F172A";
    ctx.font = "bold 15px Arial, sans-serif";
    ctx.fillText("GUARANTOR SIGN", 682, 1082);

    ctx.fillStyle = "#64748B";
    ctx.font = "13px Arial, sans-serif";
    ctx.fillText("Submit at Branch Counter • Attach Aadhaar Copy, PAN Card & 2 Passport Photos", 52, 1148);
  } else if (formId === "ladki-bahin") {
    ctx.fillStyle = "#9A3412";
    ctx.fillRect(24, 24, W - 48, 116);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 26px Georgia, serif";
    ctx.fillText("GOVERNMENT OF MAHARASHTRA • WOMEN & CHILD DEVELOPMENT", 48, 68);
    ctx.font = "bold 22px Arial, sans-serif";
    ctx.fillStyle = "#FEF3C7";
    ctx.fillText("MUKHYAMANTRI MAJHI LADKI BAHIN YOJANA – APPLICATION FORM", 48, 104);
    ctx.font = "14px Arial, sans-serif";
    ctx.fillText("Application Fee: ₹0 (FREE at Anganwadi / Maha e-Seva Kendra / Setu)", 48, 128);

    drawFieldRow(180, "1. APPLICANT FULL NAME*", "(Exactly as printed on Aadhaar Card)");
    drawFieldRow(255, "2. HUSBAND / FATHER NAME*", "(Full Name in BLOCK LETTERS)");
    drawFieldRow(330, "3. DISTRICT & TALUKA*", "(Maharashtra Domicile Proof Required)");
    drawFieldRow(405, "4. ANNUAL FAMILY INCOME*", "(Must be below ₹2.5 Lakh – Ration Card / Tahsildar Cert)");
    drawFieldRow(480, "5. BANK NAME & IFSC*", "(Must be Aadhaar-Seeded DBT Active Account)");
    drawFieldRow(555, "6. MARITAL STATUS & DOB*", "(Age 21 to 65 Years Eligible)");

    ctx.fillStyle = "#FFF7ED";
    ctx.fillRect(48, 636, W - 96, 210);
    ctx.strokeStyle = "#EA580C";
    ctx.lineWidth = 2;
    ctx.strokeRect(48, 636, W - 96, 210);

    ctx.fillStyle = "#9A3412";
    ctx.font = "bold 19px Arial, sans-serif";
    ctx.fillText("MANDATORY SUPPORTING DOCUMENTS (SELF-ATTESTED COPIES)", 68, 672);
    ctx.fillStyle = "#1E293B";
    ctx.font = "16px Arial, sans-serif";
    ctx.fillText("1. Aadhaar Card Copy (Mobile linked for OTP / e-KYC)", 68, 708);
    ctx.fillText("2. Maharashtra Domicile Certificate (or 15-yr old Ration Card / Voter ID / School LC)", 68, 740);
    ctx.fillText("3. Yellow or Orange Ration Card (No Income Certificate needed) OR Income Cert < ₹2.5L", 68, 772);
    ctx.fillText("4. Bank Passbook First Page Copy (Aadhaar DBT Seeded) + Passport Photograph", 68, 804);

    ctx.strokeStyle = "#0F172A";
    ctx.lineWidth = 2;
    ctx.strokeRect(52, 886, 460, 190);
    ctx.fillStyle = "#0F172A";
    ctx.font = "bold 16px Arial, sans-serif";
    ctx.fillText("SELF-DECLARATION (HAMIPATRA) SIGNATURE", 72, 920);
    ctx.font = "14px Arial, sans-serif";
    ctx.fillStyle = "#475569";
    ctx.fillText("I declare family income is under ₹2.5 Lakh & no family member", 72, 952);
    ctx.fillText("is an income-tax payer or permanent government employee.", 72, 974);
    ctx.fillStyle = "#0F172A";
    ctx.font = "bold 15px Arial, sans-serif";
    ctx.fillText("Signature / Left Thumb Impression: _______________________", 72, 1052);

    ctx.strokeRect(560, 886, 280, 190);
    ctx.fillStyle = "#475569";
    ctx.font = "bold 16px Arial, sans-serif";
    ctx.fillText("PASTE RECENT", 635, 968);
    ctx.fillText("PASSPORT PHOTO", 622, 994);
    ctx.font = "13px Arial, sans-serif";
    ctx.fillText("(Do not staple on face)", 628, 1022);
  } else {
    ctx.fillStyle = "#0F4C81";
    ctx.fillRect(24, 24, W - 48, 108);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 27px Georgia, serif";
    ctx.fillText("NATIONAL CITIZEN BANK OF INDIA – RE-KYC & NOMINATION", 48, 72);
    ctx.font = "16px Arial, sans-serif";
    ctx.fillStyle = "#BAE6FD";
    ctx.fillText("RBI MANDATORY CKYC UPDATION FORM (FILL IN CAPITAL LETTERS ONLY)", 48, 106);

    drawFieldRow(175, "1. ACCOUNT HOLDER NAME*", "(Full Name as per Passbook – No Initials)");
    drawFieldRow(250, "2. HOME BRANCH & CIF*", "(Enter Branch Name Only; Never Say Full PIN)");
    drawFieldRow(325, "3. OVD / KYC PROOF TYPE*", "(Aadhaar / Voter ID / Driving License / Passport)");
    drawFieldRow(400, "4. PAN / FORM 60 STATUS*", "(Attach PAN Copy or Sign Form 60 if no PAN)");
    drawFieldRow(475, "5. NOMINEE NAME & AGE*", "(Person authorized to claim balance)");

    ctx.fillStyle = "#F0F9FF";
    ctx.fillRect(48, 560, W - 96, 260);
    ctx.strokeStyle = "#0369A1";
    ctx.lineWidth = 2;
    ctx.strokeRect(48, 560, W - 96, 260);

    ctx.fillStyle = "#0C4A6E";
    ctx.font = "bold 19px Arial, sans-serif";
    ctx.fillText("DECLARATION, INDEMNITY & OPTIONAL ADD-ON SERVICES", 68, 598);

    ctx.fillStyle = "#1E293B";
    ctx.font = "16px Arial, sans-serif";
    ctx.fillText("• Indemnity: Account holder indemnifies the bank against outdated address notices.", 68, 636);
    ctx.fillText("• CKYC Registry: Details will be synced with Central KYC Records Registry.", 68, 670);

    ctx.strokeStyle = "#0F172A";
    ctx.strokeRect(68, 704, 22, 22);
    ctx.font = "bold 20px Arial, sans-serif";
    ctx.fillText("✓", 72, 722);
    ctx.font = "bold 16px Arial, sans-serif";
    ctx.fillText("OPTIONAL: Enable Paid SMS Alerts (₹18/qtr) & Auto-Sweep Fixed Deposit.", 102, 721);

    ctx.strokeRect(68, 748, 22, 22);
    ctx.fillText("✓", 72, 766);
    ctx.fillText("OPTIONAL: Enroll in Paid Accidental Insurance Cover (₹590/year auto-debit).", 102, 765);

    ctx.strokeStyle = "#0F172A";
    ctx.lineWidth = 2;
    ctx.strokeRect(52, 868, 420, 200);
    ctx.fillStyle = "#0F172A";
    ctx.font = "bold 16px Arial, sans-serif";
    ctx.fillText("SPECIMEN SIGNATURE (STRICTLY INSIDE BOX)", 80, 1052);
    ctx.fillStyle = "#DC2626";
    ctx.font = "13px Arial, sans-serif";
    ctx.fillText("*Signature touching box border will cause rejection", 92, 898);

    ctx.strokeRect(530, 868, 310, 200);
    ctx.fillStyle = "#334155";
    ctx.font = "bold 16px Arial, sans-serif";
    ctx.fillText("AFFIX PASSPORT PHOTO", 590, 966);
    ctx.font = "13px Arial, sans-serif";
    ctx.fillText("Carry Original Aadhaar & PAN to Bank", 576, 996);
  }
}
