import { PatientType, PrismaClient, Sex, VisitStatus } from '@prisma/client';

const prisma = new PrismaClient();
const DEMO_PREFIX = 'DEMO-2026-';
const TOTAL_PATIENTS = 100;

const firstNames = ['Aira', 'Bianca', 'Carlo', 'Dana', 'Ethan', 'Faith', 'Gabriel', 'Hannah', 'Ian', 'Janelle'];
const lastNames = ['Aquino', 'Bautista', 'Cruz', 'Dela Rosa', 'Espiritu', 'Flores', 'Garcia', 'Hernandez', 'Ignacio', 'Jimenez'];
const programs = [
  'BS in Information Technology',
  'BS in Nursing',
  'BS in Pharmacy',
  'BS in Psychology',
  'BS in Business Administration',
] as const;
const complaints = ['Headache', 'Cough and colds', 'Minor wound', 'Abdominal discomfort', 'Dizziness'];

function dateMonthsAgo(months: number, dayOffset = 0) {
  const date = new Date(2026, 11 - months, 12 + dayOffset, 9, 30);
  return date;
}

async function main() {
  if ((process.env.NODE_ENV ?? 'development').toLowerCase() === 'production') {
    throw new Error('Demo patient data cannot be seeded with NODE_ENV=production.');
  }

  console.log(`[demo-patients] Creating or preserving ${TOTAL_PATIENTS} synthetic patient records...`);

  for (let index = 1; index <= TOTAL_PATIENTS; index += 1) {
    const number = `${DEMO_PREFIX}${String(index).padStart(4, '0')}`;
    const firstName = firstNames[(index - 1) % firstNames.length];
    const lastName = lastNames[Math.floor((index - 1) / firstNames.length) % lastNames.length];
    const program = programs[(index - 1) % programs.length];
    const hasAllergy = index % 3 === 0;
    const hasCondition = index % 4 === 0;
    const hasVisit = index % 2 === 0;

    await prisma.patient.upsert({
      where: { patientNumber: number },
      // Re-running the script leaves existing demo data intact, so it is safe
      // to use whenever a fuller directory is needed during development.
      update: {},
      create: {
        patientNumber: number,
        type: PatientType.STUDENT,
        firstName,
        middleName: index % 5 === 0 ? 'Marie' : null,
        lastName,
        email: `demo.student.${String(index).padStart(3, '0')}@example.test`,
        phone: `+63 917 ${String(1000000 + index).slice(0, 3)} ${String(1000000 + index).slice(3)}`,
        address: `${index} Demo Street, Baguio City`,
        birthDate: new Date(2003 + (index % 5), index % 12, 2 + (index % 25)),
        sex: index % 2 === 0 ? Sex.FEMALE : Sex.MALE,
        studentProfile: {
          create: {
            studentId: `DEMO-S${String(index).padStart(4, '0')}`,
            program,
            yearLevel: (index % 4) + 1,
            section: String.fromCharCode(65 + (index % 3)),
          },
        },
        emergencyContacts: {
          create: { name: `${firstName} Guardian`, relationship: index % 2 ? 'Parent' : 'Sibling', phone: `+63 918 ${String(2000000 + index).slice(0, 3)} ${String(2000000 + index).slice(3)}` },
        },
        medicalHistories: index % 5 === 0 ? {
          create: { summary: 'Previous clinic assessment', notes: 'Synthetic demonstration history.', recordedAt: dateMonthsAgo(10, index), isActive: false },
        } : undefined,
        allergies: hasAllergy ? {
          create: { allergen: index % 2 ? 'Peanuts' : 'Penicillin', reaction: index % 2 ? 'Rash' : 'Hives', severity: index % 2 ? 'MILD' : 'MODERATE', isActive: true },
        } : undefined,
        conditions: hasCondition ? {
          create: { name: index % 2 ? 'Asthma' : 'Migraine', diagnosedAt: dateMonthsAgo(18, index), notes: 'Synthetic demonstration condition.', isActive: true },
        } : undefined,
        vaccinations: index % 3 !== 1 ? {
          create: { vaccineName: 'Hepatitis B', dose: `Dose ${(index % 3) + 1}`, doseNumber: (index % 3) + 1, receivedAt: dateMonthsAgo((index % 8) + 1, index), sourceProvider: 'Brokenshire Clinic' },
        } : undefined,
        screenings: index % 3 === 1 ? {
          create: { screeningType: 'Annual health screening', screenedAt: dateMonthsAgo((index % 6) + 1, index), result: index % 7 === 0 ? 'ABNORMAL' : 'NORMAL', findings: index % 7 === 0 ? 'For follow-up assessment.' : 'No significant findings.', recommendations: index % 7 === 0 ? 'Schedule a clinic consultation.' : 'Continue routine preventive care.' },
        } : undefined,
        healthRecord: index % 4 === 1 ? {
          create: {
            nationality: 'Filipino',
            presentHistory: 'Self-reported for demonstration purposes.',
            pastMedicalHistory: { Asthma: { answer: hasCondition ? 'YES' : 'NO' } },
            familyHistory: { Diabetes: { answer: index % 6 === 0 ? 'YES' : 'NO' } },
            physicalExamination: { entries: [{ id: `demo-exam-${index}`, recordedAt: dateMonthsAgo(2, index).toISOString(), recordedBy: 'Demo Clinic Nurse', values: { Height: `${150 + (index % 30)} cm`, Weight: `${45 + (index % 35)} kg` } }] },
          },
        } : undefined,
        visits: hasVisit ? {
          create: {
            visitDate: dateMonthsAgo((index % 5) + 1, index),
            chiefComplaint: complaints[index % complaints.length],
            status: VisitStatus.COMPLETED,
            notes: 'Synthetic demonstration encounter.',
            vitalSigns: { create: { temperatureC: 36.5 + (index % 8) / 10, systolicBp: 108 + (index % 18), diastolicBp: 70 + (index % 10), pulseRate: 68 + (index % 18), respiratoryRate: 16 + (index % 4), oxygenSaturation: 97 + (index % 3), heightCm: 150 + (index % 30), weightKg: 45 + (index % 35), recordedAt: dateMonthsAgo((index % 5) + 1, index) } },
            consultations: index % 4 === 0 ? {
              create: {
                assessment: 'Minor acute concern',
                plan: 'Supportive care and return if symptoms persist.',
                diagnoses: { create: { description: 'Synthetic demonstration diagnosis' } },
                treatments: { create: { description: 'Health education provided' } },
              },
            } : undefined,
          },
        } : undefined,
      },
    });
  }

  const count = await prisma.patient.count({ where: { patientNumber: { startsWith: DEMO_PREFIX } } });
  console.log(`[demo-patients] Ready: ${count} synthetic patient records with varied clinical data.`);
}

main()
  .finally(async () => prisma.$disconnect())
  .catch((error) => {
    console.error('[demo-patients] Failed:', error);
    process.exitCode = 1;
  });
