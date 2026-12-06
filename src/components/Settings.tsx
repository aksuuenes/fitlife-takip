import React from 'react';
import RemindersCard from './settings/RemindersCard';
import ExportCard from './settings/ExportCard';

/** Ayarlar: hatırlatmalar, verilerim, görünüm. */
export default function Settings() {
  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <h1 className="hidden md:block font-display font-black text-3xl text-slate-900 dark:text-white">Ayarlar</h1>
      <RemindersCard />
      <ExportCard />
    </div>
  );
}
