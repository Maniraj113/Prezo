'use client'

import dynamic from 'next/dynamic'
import { ComponentProps } from 'react'
import { DoctorListClient } from './DoctorListClient'

const LazyDoctorListClient = dynamic(
  () => import('./DoctorListClient').then(mod => mod.DoctorListClient),
  { ssr: false }
)

type Props = ComponentProps<typeof DoctorListClient>

export function DoctorListWrapper(props: Props) {
  return <LazyDoctorListClient {...props} />
}
