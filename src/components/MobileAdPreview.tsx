import { useState } from 'react';
import { Bookmark, Heart, MessageCircle, MoreHorizontal, Share2, ThumbsUp } from 'lucide-react';
import { CreativeAngle } from '../types/simulator';

interface MobileAdPreviewProps {
  brandName: string;
  primaryText: string;
  headline: string;
  cta: string;
  creativeAngle: CreativeAngle;
  imageSrc?: string;
  destinationDomain?: string;
}

export function MobileAdPreview({
  brandName,
  primaryText,
  headline,
  cta,
  creativeAngle,
  imageSrc,
  destinationDomain = 'kora-urban.fr',
}: MobileAdPreviewProps) {
  const [channel, setChannel] = useState<'facebook' | 'instagram'>('instagram');
  const [imgError, setImgError] = useState(false);

  const initials = brandName
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg bg-[#F8FAFC] dark:bg-[#0B1120] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Aperçu Fil Mobile</span>
        <div className="inline-flex p-0.5 bg-slate-200/80 dark:bg-[#162032] rounded-md">
          <button
            type="button"
            onClick={() => setChannel('instagram')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
              channel === 'instagram'
                ? 'bg-white dark:bg-[#0F172A] text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Instagram
          </button>
          <button
            type="button"
            onClick={() => setChannel('facebook')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
              channel === 'facebook'
                ? 'bg-white dark:bg-[#0F172A] text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Facebook
          </button>
        </div>
      </div>

      {/* Phone Frame Container (adapts to Dark Mode per analyst preference) */}
      <div className="mx-auto max-w-[310px] bg-white dark:bg-[#162032] border border-slate-300 dark:border-[#1E293B] rounded-xl overflow-hidden">
        {/* Post Header */}
        <div className="px-3 py-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-slate-900 dark:bg-[#1877F2] text-white text-xs font-semibold flex items-center justify-center shrink-0">
              {initials || 'AD'}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                {brandName}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Sponsorisé · {creativeAngle}
              </div>
            </div>
          </div>
          <MoreHorizontal className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
        </div>

        {/* Facebook Primary Text sits above image */}
        {channel === 'facebook' && (
          <div className="px-3 pb-2.5 text-xs text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line">
            {primaryText || 'Votre texte principal apparaîtra ici...'}
          </div>
        )}

        {/* Creative Visual Slot */}
        <div className="relative w-full aspect-square bg-slate-100 dark:bg-[#0B1120] border-y border-slate-200 dark:border-[#1E293B] flex items-center justify-center overflow-hidden">
          {imageSrc && !imgError ? (
            <img
              src={imageSrc}
              alt={headline || 'Aperçu créative publicitaire'}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="p-6 text-center space-y-2">
              <div className="mx-auto w-12 h-12 rounded-lg bg-slate-200/80 dark:bg-[#1E293B] flex items-center justify-center text-slate-500 dark:text-slate-300 text-xs font-semibold">
                IMG
              </div>
              <div className="text-xs font-medium text-slate-700 dark:text-slate-200">
                {headline || 'Visuel créatif en attente'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Importez une image locale ou collez une URL pour prévisualiser le rendu réel
              </div>
            </div>
          )}
        </div>

        {/* CTA Banner Bar */}
        <div className="px-3 py-2.5 bg-slate-50 dark:bg-[#0F172A] border-b border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {destinationDomain}
            </div>
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              {headline || 'Titre accrocheur de votre offre'}
            </div>
          </div>
          <span className="px-2.5 py-1.5 text-xs font-semibold bg-[#1877F2] text-white rounded-md whitespace-nowrap shrink-0">
            {cta}
          </span>
        </div>

        {/* Social Actions + Instagram Caption */}
        {channel === 'instagram' ? (
          <div className="px-3 py-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
              <div className="flex items-center gap-3">
                <Heart className="w-4 h-4" />
                <MessageCircle className="w-4 h-4" />
                <Share2 className="w-4 h-4" />
              </div>
              <Bookmark className="w-4 h-4" />
            </div>
            <div className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
              <span className="font-semibold mr-1.5">{brandName.toLowerCase().replace(/\s+/g, '')}</span>
              {primaryText || 'Votre texte principal apparaîtra ici...'}
            </div>
          </div>
        ) : (
          <div className="px-3 py-2 flex items-center justify-around text-xs text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <ThumbsUp className="w-3.5 h-3.5" /> J’aime
            </span>
            <span className="inline-flex items-center gap-1">
              <MessageCircle className="w-3.5 h-3.5" /> Commenter
            </span>
            <span className="inline-flex items-center gap-1">
              <Share2 className="w-3.5 h-3.5" /> Partager
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
