import { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Download,
  GraduationCap,
  ShieldCheck,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { StudentIdentity } from '../types/simulator';

interface LearnerOnboardingModalProps {
  initialStudent?: StudentIdentity;
  prefilledNotice?: string | null;
  onIdentify: (student: StudentIdentity) => void;
  onImportJson: (rawText: string) => { ok: boolean; error?: string; needsIdentity?: boolean };
  onOpenTrainerSpace?: () => void;
}

export function LearnerOnboardingModal({
  initialStudent,
  prefilledNotice,
  onIdentify,
  onImportJson,
  onOpenTrainerSpace,
}: LearnerOnboardingModalProps) {
  const [fullName, setFullName] = useState(initialStudent?.fullName || '');
  const [studentIdOrEmail, setStudentIdOrEmail] = useState(
    initialStudent?.studentIdOrEmail || ''
  );
  const [program, setProgram] = useState<'Marketing Digital' | 'Business Digital'>(
    initialStudent?.program === 'Business Digital' ? 'Business Digital' : 'Marketing Digital'
  );
  const [classCode, setClassCode] = useState(initialStudent?.classCode || '');
  const [formError, setFormError] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(prefilledNotice || null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      setFormError('Veuillez renseigner votre prénom et nom complet.');
      return;
    }
    if (studentIdOrEmail.trim().length < 2) {
      setFormError('Veuillez renseigner votre email ou matricule étudiant.');
      return;
    }
    if (classCode.trim().length < 2) {
      setFormError('Veuillez saisir le code session ou groupe communiqué par votre enseignant.');
      return;
    }
    setFormError(null);
    onIdentify({
      fullName: fullName.trim(),
      studentIdOrEmail: studentIdOrEmail.trim(),
      program,
      classCode: classCode.trim().toUpperCase(),
      identifiedAt: new Date().toISOString(),
    });
  }

  function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = onImportJson(String(reader.result || ''));
      if (!res.ok) {
        setFormError(res.error || 'Fichier de sauvegarde invalide.');
      } else if (res.needsIdentity) {
        setFormError(null);
        setImportNotice(
          'Sauvegarde chargée. Complétez votre profil apprenant ci-dessous pour accéder au simulateur.'
        );
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div className="w-full max-w-lg bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl overflow-hidden shadow-xl">
        {/* Top Banner */}
        <div className="px-6 py-5 border-b border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#162032] flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#1877F2] text-white flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#1877F2] dark:text-blue-400">
                AdLab & Analytics Simulator
              </div>
              <h1
                id="onboarding-title"
                className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5"
              >
                Identification apprenant obligatoire
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                Votre identité est associée à la sauvegarde locale de session, aux exports .json, au bilan PDF et aux envois vers le webhook enseignant.
              </p>
            </div>
          </div>
          {onOpenTrainerSpace && (
            <button
              type="button"
              onClick={onOpenTrainerSpace}
              className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md whitespace-nowrap shrink-0"
            >
              Accès Formateur
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {importNotice && (
            <div className="p-3 rounded-lg bg-[#EFF6FF] dark:bg-blue-950/40 border border-[#BFDBFE] dark:border-blue-800/60 text-xs text-[#1D4ED8] dark:text-blue-300 flex items-start gap-2">
              <UserCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{importNotice}</span>
            </div>
          )}

          {formError && (
            <div className="p-3 rounded-lg bg-[#FEF2F2] dark:bg-red-950/40 border border-[#FECACA] dark:border-red-900/60 text-xs text-[#DC2626] dark:text-red-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Prénom & Nom <span className="text-[#DC2626]">*</span>
              </label>
              <input
                type="text"
                required
                autoFocus
                placeholder="Ex : Camille Laurent"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#1877F2]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Email ou Matricule <span className="text-[#DC2626]">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="Ex : camille.laurent@ecole.fr ou MAT-2026-042"
                value={studentIdOrEmail}
                onChange={(e) => setStudentIdOrEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#1877F2]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Filière <span className="text-[#DC2626]">*</span>
              </label>
              <select
                value={program}
                onChange={(e) =>
                  setProgram(e.target.value as 'Marketing Digital' | 'Business Digital')
                }
                className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#1877F2]"
              >
                <option value="Marketing Digital">Marketing Digital</option>
                <option value="Business Digital">Business Digital</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Code Session / Groupe <span className="text-[#DC2626]">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="Ex : MKT-2026-G1"
                value={classCode}
                onChange={(e) => setClassCode(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-num uppercase bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#1877F2]"
              />
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-[#059669] shrink-0" />
            <span>
              Si vous avez déjà démarré sur ce navigateur avec le même matricule et code session, votre progression sera automatiquement restaurée.
            </span>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-[#E2E8F0] dark:border-[#1E293B]">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#162032] border border-transparent dark:border-[#1E293B] hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Importer une sauvegarde (.json)</span>
            </button>

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#1877F2] hover:bg-[#1565D8] rounded-lg transition-colors whitespace-nowrap"
            >
              <span>Accéder au simulateur</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface SwitchLearnerModalProps {
  student: StudentIdentity;
  onExportJson: () => void;
  onConfirmSwitch: () => void;
  onCancel: () => void;
}

export function SwitchLearnerModal({
  student,
  onExportJson,
  onConfirmSwitch,
  onCancel,
}: SwitchLearnerModalProps) {
  const [exported, setExported] = useState(false);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Changer d'apprenant"
    >
      <div className="w-full max-w-md bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl overflow-hidden shadow-xl">
        <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Changer d’apprenant
          </h2>
          <button
            type="button"
            onClick={onCancel}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] space-y-1">
            <div className="text-slate-500 dark:text-slate-400">Session active</div>
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              {student.fullName} · {student.classCode}
            </div>
            <div className="text-slate-600 dark:text-slate-400">
              {student.program} · {student.studentIdOrEmail}
            </div>
          </div>

          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
            Avant de passer à un autre apprenant, il est recommandé d’exporter votre sauvegarde <span className="font-mono-num font-medium">.json</span> pour conserver une copie portable de votre progression. Votre session reste également archivée dans ce navigateur sous votre code session.
          </p>

          <button
            type="button"
            onClick={() => {
              onExportJson();
              setExported(true);
            }}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#1877F2] dark:text-blue-400 bg-[#EFF6FF] dark:bg-blue-950/40 border border-[#BFDBFE] dark:border-blue-800/60 hover:bg-[#DBEAFE] dark:hover:bg-blue-900/50 rounded-lg transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>
              {exported
                ? 'Sauvegarde .json téléchargée ✓'
                : 'Exporter ma sauvegarde (.json) avant de quitter'}
            </span>
          </button>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0] dark:border-[#1E293B]">
            <button
              type="button"
              onClick={onCancel}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-[#162032] hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={onConfirmSwitch}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-[#1877F2] hover:bg-slate-800 dark:hover:bg-[#1565D8] rounded-lg"
            >
              Changer d’apprenant
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
