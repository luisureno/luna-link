'use client'

import { useLanguage } from '@/context/LanguageContext'
import { Card } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'

export default function UnitsPage() {
  const { t } = useLanguage()

  return (
    <div>
      <PageHeader title={t('units.title')} subtitle={t('units.subtitle')} />
      <Card title={t('units.emptyTitle')}>
        <p className="max-w-xl text-lg text-muted">{t('units.emptyText')}</p>
      </Card>
    </div>
  )
}
