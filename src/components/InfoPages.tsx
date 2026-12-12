import { useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, Mail, ShieldCheck } from 'lucide-react';
import { submitContactInquiry } from '../lib/catalogService';
import type { AppPage } from '../types/game';

interface InfoPagesProps {
  page: Extract<AppPage, 'about' | 'contact' | 'privacy' | 'terms'>;
  onBack: () => void;
}

export function InfoPages({ page, onBack }: InfoPagesProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setStatus('sending');
    setErrorMsg('');
    try {
      await submitContactInquiry({ name, email, subject, message });
      setStatus('sent');
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setStatus('error');
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send message.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to GameVault</span>
      </button>

      {page === 'about' && (
        <article className="bg-[#13151B] border border-zinc-800 rounded-2xl p-6 sm:p-10 space-y-6">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-orange-400">
            <ShieldCheck className="w-4 h-4" />
            <span>About Our Platform</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white">
            About GameVault
          </h1>
          <p className="text-zinc-300 leading-relaxed">
            GameVault is an editorial PC gaming catalog built for players who value fast
            discovery, transparent hardware requirements, and verified official distribution
            channels. Every game profile provides minimum and recommended specs, patch histories,
            visual previews, and direct links to authorized storefronts including Steam, GOG, Epic
            Games, and publisher CDNs.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-zinc-800">
            <div>
              <h2 className="font-display text-base font-bold text-white">100% Authorized</h2>
              <p className="text-sm text-zinc-400 mt-1">
                Every download link points strictly to official publisher or licensed storefront channels.
              </p>
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-white">Spec Transparency</h2>
              <p className="text-sm text-zinc-400 mt-1">
                Verified storage footprint, platform support, and hardware baselines on every title.
              </p>
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-white">Live Database</h2>
              <p className="text-sm text-zinc-400 mt-1">
                Curated continuously through our administrative console with instant catalog updates.
              </p>
            </div>
          </div>
        </article>
      )}

      {page === 'contact' && (
        <section className="bg-[#13151B] border border-zinc-800 rounded-2xl p-6 sm:p-10 space-y-6">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-orange-400">
            <Mail className="w-4 h-4" />
            <span>Support &amp; Submissions</span>
          </div>
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white">
              Contact GameVault
            </h1>
            <p className="text-sm text-zinc-400 mt-2">
              Submit official developer press kits, mirror corrections, or catalog inquiries.
            </p>
          </div>

          {status === 'sent' ? (
            <div className="p-6 rounded-xl bg-emerald-950/30 border border-emerald-700/50 text-emerald-200 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Inquiry received</p>
                <p className="text-sm text-emerald-300/90 mt-1">
                  Thank you for contacting GameVault. Our editorial team will review your message shortly.
                </p>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-name" className="block text-xs font-medium text-zinc-400 mb-1.5">
                    Your Name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Mercer"
                    className="w-full h-11 px-4 rounded-lg bg-[#0B0C10] border border-zinc-800 text-sm text-white focus:outline-none focus:border-red-500"
                  />
                </div>
                <div>
                  <label htmlFor="contact-email" className="block text-xs font-medium text-zinc-400 mb-1.5">
                    Email Address
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="studio@example.com"
                    className="w-full h-11 px-4 rounded-lg bg-[#0B0C10] border border-zinc-800 text-sm text-white focus:outline-none focus:border-red-500"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="contact-subject" className="block text-xs font-medium text-zinc-400 mb-1.5">
                  Subject
                </label>
                <input
                  id="contact-subject"
                  type="text"
                  required
                  minLength={2}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Official Storefront Link Submission"
                  className="w-full h-11 px-4 rounded-lg bg-[#0B0C10] border border-zinc-800 text-sm text-white focus:outline-none focus:border-red-500"
                />
              </div>
              <div>
                <label htmlFor="contact-message" className="block text-xs font-medium text-zinc-400 mb-1.5">
                  Message
                </label>
                <textarea
                  id="contact-message"
                  required
                  minLength={10}
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Include game title, official publisher link, or inquiry details..."
                  className="w-full p-4 rounded-lg bg-[#0B0C10] border border-zinc-800 text-sm text-white focus:outline-none focus:border-red-500"
                />
              </div>
              {status === 'error' && <p className="text-sm text-red-400">{errorMsg}</p>}
              <button
                type="submit"
                disabled={status === 'sending'}
                className="h-11 px-6 rounded-lg bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-500 hover:to-orange-500 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                {status === 'sending' ? 'Sending...' : 'Send Message'}
              </button>
            </form>
          )}
        </section>
      )}

      {page === 'privacy' && (
        <article className="bg-[#13151B] border border-zinc-800 rounded-2xl p-6 sm:p-10 space-y-5">
          <h1 className="font-display text-3xl font-extrabold text-white">Privacy Policy</h1>
          <p className="text-sm text-zinc-400">Last updated: December 2026</p>
          <p className="text-zinc-300 leading-relaxed">
            GameVault respects visitor privacy. Browsing the PC game catalog requires no account
            registration. Your recently viewed game history is stored strictly in your own browser
            local storage and can be cleared at any time.
          </p>
          <h2 className="font-display text-xl font-bold text-white pt-2">
            Newsletter &amp; Contact Information
          </h2>
          <p className="text-zinc-300 leading-relaxed">
            Email addresses submitted through the newsletter subscription form or contact page are
            stored securely in our protected database and are accessible exclusively to verified
            GameVault administrators. We never sell or share subscriber information with third
            parties.
          </p>
          <h2 className="font-display text-xl font-bold text-white pt-2">
            External Storefronts
          </h2>
          <p className="text-zinc-300 leading-relaxed">
            Clicking an official download or authorized mirror link navigates to third-party
            storefronts (such as Steam, GOG, or Epic Games), which operate under their own privacy
            policies.
          </p>
        </article>
      )}

      {page === 'terms' && (
        <article className="bg-[#13151B] border border-zinc-800 rounded-2xl p-6 sm:p-10 space-y-5">
          <h1 className="font-display text-3xl font-extrabold text-white">
            Terms &amp; Conditions
          </h1>
          <p className="text-sm text-zinc-400">Last updated: December 2026</p>
          <p className="text-zinc-300 leading-relaxed">
            By accessing GameVault, you agree to use this catalog strictly for lawful PC game
            discovery, hardware specification comparison, and navigation to legitimate,
            publisher-authorized distribution platforms.
          </p>
          <h2 className="font-display text-xl font-bold text-white pt-2">
            Authorized Distribution Policy
          </h2>
          <p className="text-zinc-300 leading-relaxed">
            GameVault does not host, index, or distribute unauthorized, pirated, or modified game
            binaries. All listed titles link exclusively to official digital storefronts, developer
            releases, or authorized mirrors.
          </p>
          <h2 className="font-display text-xl font-bold text-white pt-2">
            Intellectual Property
          </h2>
          <p className="text-zinc-300 leading-relaxed">
            All game titles, developer names, and publisher marks remain the intellectual property
            of their respective owners.
          </p>
        </article>
      )}
    </div>
  );
}
