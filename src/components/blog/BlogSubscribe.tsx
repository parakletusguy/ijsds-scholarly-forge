import { useState } from 'react';
import { api } from '@/lib/apiClient';

/** "Get new posts by email": starts a double opt-in (the server sends a confirmation email). */
export const BlogSubscribe = ({ tone = 'light' }: { tone?: 'light' | 'plain' }) => {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState('sending');
    try {
      const res = await api.post<{ message?: string }>('/api/blog/subscribe', { email });
      setMessage(res?.message ?? 'Check your inbox to confirm your subscription.');
      setState('done');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      setState('error');
    }
  };

  return (
    <div className={tone === 'light' ? 'bg-white border border-stone-200 p-6 md:p-7' : ''}>
      <p className="font-headline text-xl text-stone-900">Get new posts by email</p>
      <p className="mt-1.5 font-body text-sm text-stone-600 leading-relaxed">
        News, calls for papers and perspectives from the editorial office. Unsubscribe any time.
      </p>
      {state === 'done' ? (
        <p role="status" className="mt-4 font-body text-sm text-stone-800">{message}</p>
      ) : (
        <form onSubmit={submit} className="mt-4 flex flex-col sm:flex-row gap-2">
          <label className="flex-1">
            <span className="sr-only">Email address</span>
            <input
              type="email"
              required
              autoComplete="email"
              placeholder="you@university.edu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2.5 font-body text-sm bg-white border border-stone-300 focus:border-primary focus:outline-none"
            />
          </label>
          <button
            type="submit"
            disabled={state === 'sending'}
            className="bg-primary hover:bg-[#8f3514] text-white px-5 py-2.5 font-body text-sm font-semibold transition-colors disabled:opacity-60"
          >
            {state === 'sending' ? 'Subscribing…' : 'Subscribe'}
          </button>
        </form>
      )}
      {state === 'error' && <p role="alert" className="mt-2 font-body text-sm text-red-700">{message}</p>}
    </div>
  );
};
