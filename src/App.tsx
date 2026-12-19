import { useEffect } from 'react'
import { ToastHost } from './components/ToastHost'
import { LockScreen } from './components/LockScreen'
import { useLocked } from './lib/lock'
import { useScannerInput } from './lib/scanner'
import { requestPersistentStorage } from './lib/db'
import { warmUpOcr } from './lib/ocr'
import { useRoute } from './lib/router'
import { Count } from './screens/Count'
import { CountLocation } from './screens/CountLocation'
import { CountRun } from './screens/CountRun'
import { RunSummary } from './screens/RunSummary'
import { Data } from './screens/Data'
import { Labels } from './screens/Labels'
import { Cleanup } from './screens/Cleanup'
import { Dupes } from './screens/Dupes'
import { Due } from './screens/Due'
import { Equipment } from './screens/Equipment'
import { Converter } from './screens/Converter'
import { Shop } from './screens/Shop'
import { Lube } from './screens/Lube'
import { ShelfLife } from './screens/ShelfLife'
import { Plan } from './screens/Plan'
import { Sizes } from './screens/Sizes'
import { FindPhoto } from './screens/FindPhoto'
import { Tidy } from './screens/Tidy'
import { MachineDetail } from './screens/MachineDetail'
import { MachineEdit } from './screens/MachineEdit'
import { PhotoWalk } from './screens/PhotoWalk'
import { PhotoCheck } from './screens/PhotoCheck'
import { More } from './screens/More'
import { Todo } from './screens/Todo'
import { VendorDetail, Vendors } from './screens/Vendors'
import { PartDetail } from './screens/PartDetail'
import { PartEdit } from './screens/PartEdit'
import { PutAway } from './screens/PutAway'
import { McCheck } from './screens/McCheck'
import { Sync } from './screens/Sync'
import { startAutoSync } from './lib/sync'
import { LocTidy } from './screens/LocTidy'
import { PartList } from './screens/PartList'
import { Home } from './screens/Home'
import { Scan } from './screens/Scan'
import { Settings } from './screens/Settings'
import { Shelf } from './screens/Shelf'

export default function App() {
  const locked = useLocked()
  useScannerInput(!locked)
  if (locked) return <LockScreen />
  return (
    <>
      <Screen />
      <ToastHost />
    </>
  )
}

function Screen() {
  const route = useRoute()

  useEffect(() => {
    requestPersistentStorage()
    warmUpOcr()
    startAutoSync()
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
      return <PartEdit key="new" cage={route.cage} loc={route.loc} fill={route.fill} machine={route.machine} />
    case 'count':
      return <Count />
    case 'run':
      return <CountRun id={route.id} />
    case 'loc':
      return <CountLocation key={route.id + route.loc} runId={route.id} loc={route.loc} />
    case 'loctidy':
      return <LocTidy />
    case 'mccheck':
      return <McCheck />
    case 'sync':
      return <Sync />
    case 'putaway':
      return <PutAway cage={route.cage} />
    case 'cleanup':
      return <Cleanup />
    case 'tidy':
      return <Tidy key={route.mode} mode={route.mode} />
    case 'findphoto':
      return <FindPhoto />
    case 'sizes':
      return <Sizes key={(route.q ?? '') + '|' + (route.tab ?? '')} q={route.q} tab={route.tab} />
    case 'shelflife':
      return <ShelfLife />
    case 'lube':
      return <Lube />
    case 'shop':
      return <Shop tab={route.tab} />
    case 'converter':
      return <Converter />
    case 'plan':
      return <Plan />
    case 'equipment':
      return <Equipment />
    case 'machine':
      return <MachineDetail key={route.id} id={route.id} />
    case 'machineEdit':
      return <MachineEdit key={route.id ?? 'new'} id={route.id} />
    case 'due':
      return <Due key={`${route.days}-${route.crit}`} days={route.days} crit={route.crit} />
    case 'photowalk':
      return <PhotoWalk key={(route.retake ? 'r' : 'w') + (route.loc ?? '')} retake={route.retake} shelf={route.cage && route.loc !== undefined ? { cage: route.cage, loc: route.loc } : undefined} />
    case 'photocheck':
      return <PhotoCheck />
    case 'dupes':
      return <Dupes />
    case 'more':
      return <More />
    case 'todo':
      return <Todo key={route.partId ?? ''} partId={route.partId} />
    case 'vendors':
      return <Vendors />
    case 'vendor':
      return <VendorDetail key={route.name2} name={route.name2} />
    case 'shelf':
      return <Shelf cage={route.cage} loc={route.loc} />
    case 'scan':
      return <Scan />
    case 'data':
      return <Data />
    case 'labels':
      return <Labels key={(route.ids?.join(',') ?? '') + '|' + (route.machines?.join(',') ?? '') + (route.reprint ? '|r' : '')} initialIds={route.ids} initialMachines={route.machines} reprint={route.reprint} />
    case 'runSummary':
      return <RunSummary id={route.id} />
    case 'settings':
      return <Settings />
    case 'list':
      return <PartList />
    default:
      return <Home />
  }
}
