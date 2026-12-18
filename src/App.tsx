import { useEffect } from 'react'
import { requestPersistentStorage } from './lib/db'
import { useRoute } from './lib/router'
import { Count } from './screens/Count'
import { CountLocation } from './screens/CountLocation'
import { CountRun } from './screens/CountRun'
import { RunSummary } from './screens/RunSummary'
import { Data } from './screens/Data'
import { Labels } from './screens/Labels'
import { PartDetail } from './screens/PartDetail'
import { PartEdit } from './screens/PartEdit'
import { PartList } from './screens/PartList'
import { Settings } from './screens/Settings'

export default function App() {
  const route = useRoute()

  useEffect(() => {
    requestPersistentStorage()
  }, [])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [route.name, 'id' in route ? route.id : '', 'loc' in route ? route.loc : ''])

  switch (route.name) {
    case 'part':
      return <PartDetail key={route.id} id={route.id} />
    case 'edit':
      return <PartEdit key={'e' + route.id} id={route.id} />
    case 'new':
      return <PartEdit key="new" cage={route.cage} loc={route.loc} />
    case 'count':
      return <Count />
    case 'run':
      return <CountRun id={route.id} />
    case 'loc':
      return <CountLocation key={route.id + route.loc} runId={route.id} loc={route.loc} />
    case 'data':
      return <Data />
    case 'labels':
      return <Labels key={route.ids?.join(',') ?? 'all'} initialIds={route.ids} />
    case 'runSummary':
      return <RunSummary id={route.id} />
    case 'settings':
      return <Settings />
    default:
      return <PartList />
  }
}
