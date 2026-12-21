import { lazy, Suspense, useEffect, type ComponentType } from 'react'
import { Oops } from './components/Oops'
import { ToastHost } from './components/ToastHost'
import { LockScreen } from './components/LockScreen'
import { useLocked } from './lib/lock'
import { useScannerInput } from './lib/scanner'
import { requestPersistentStorage } from './lib/db'
import { warmUpOcr } from './lib/ocr'
import { useRoute } from './lib/router'
import { PartDetail } from './screens/PartDetail'
import { startAutoSync } from './lib/sync'
import { purgeTrash } from './lib/trash'
import { PartList } from './screens/PartList'
import { Home } from './screens/Home'

// Home, Parts and the part page load with the app; every other screen loads the first time it opens
// (all are kept offline by the service worker), so the app starts fast even with thousands of parts.
const screens: (() => Promise<unknown>)[] = []
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function later<M, K extends keyof M>(load: () => Promise<M>, name: K) {
  screens.push(load)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return lazy(() => load().then((m) => ({ default: m[name] as M[K] & ComponentType<any> })))
}
const Count = later(() => import('./screens/Count'), 'Count')
const CountLocation = later(() => import('./screens/CountLocation'), 'CountLocation')
const CountRun = later(() => import('./screens/CountRun'), 'CountRun')
const RunSummary = later(() => import('./screens/RunSummary'), 'RunSummary')
const Data = later(() => import('./screens/Data'), 'Data')
const Labels = later(() => import('./screens/Labels'), 'Labels')
const Cleanup = later(() => import('./screens/Cleanup'), 'Cleanup')
const Dupes = later(() => import('./screens/Dupes'), 'Dupes')
const Due = later(() => import('./screens/Due'), 'Due')
const Equipment = later(() => import('./screens/Equipment'), 'Equipment')
const Converter = later(() => import('./screens/Converter'), 'Converter')
const Shop = later(() => import('./screens/Shop'), 'Shop')
const Lube = later(() => import('./screens/Lube'), 'Lube')
const ShelfLife = later(() => import('./screens/ShelfLife'), 'ShelfLife')
const Plan = later(() => import('./screens/Plan'), 'Plan')
const Sizes = later(() => import('./screens/Sizes'), 'Sizes')
const FindPhoto = later(() => import('./screens/FindPhoto'), 'FindPhoto')
const Tidy = later(() => import('./screens/Tidy'), 'Tidy')
const MachineDetail = later(() => import('./screens/MachineDetail'), 'MachineDetail')
const MachineEdit = later(() => import('./screens/MachineEdit'), 'MachineEdit')
const PhotoWalk = later(() => import('./screens/PhotoWalk'), 'PhotoWalk')
const PhotoCheck = later(() => import('./screens/PhotoCheck'), 'PhotoCheck')
const More = later(() => import('./screens/More'), 'More')
const Todo = later(() => import('./screens/Todo'), 'Todo')
const Changes = later(() => import('./screens/Changes'), 'Changes')
const Measure = later(() => import('./screens/Measure'), 'Measure')
const Drill = later(() => import('./screens/Drill'), 'Drill')
const ShareIn = later(() => import('./screens/ShareIn'), 'ShareIn')
const VendorDetail = later(() => import('./screens/Vendors'), 'VendorDetail')
const Vendors = later(() => import('./screens/Vendors'), 'Vendors')
const PartEdit = later(() => import('./screens/PartEdit'), 'PartEdit')
const PutAway = later(() => import('./screens/PutAway'), 'PutAway')
const McCheck = later(() => import('./screens/McCheck'), 'McCheck')
const Sync = later(() => import('./screens/Sync'), 'Sync')
const LocTidy = later(() => import('./screens/LocTidy'), 'LocTidy')
const Scan = later(() => import('./screens/Scan'), 'Scan')
const Settings = later(() => import('./screens/Settings'), 'Settings')
const Trash = later(() => import('./screens/Trash'), 'Trash')
const Lent = later(() => import('./screens/Lent'), 'Lent')
const Inbox = later(() => import('./screens/Inbox'), 'Inbox')
const Compare = later(() => import('./screens/Compare'), 'Compare')
const Shelf = later(() => import('./screens/Shelf'), 'Shelf')

/** Once the app is idle, fetch the other screens too, so opening one later is instant. */
function preloadScreens() {
  const run = () => screens.forEach((load) => load().catch(() => {}))
  if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 4000 })
  else setTimeout(run, 2000)
}

export default function App() {
  const locked = useLocked()
  useScannerInput(!locked)
  if (locked) return <LockScreen />
  return (
    <>
      <Oops>
        <Suspense fallback={<div className="screen" />}>
          <Screen />
        </Suspense>
      </Oops>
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
    preloadScreens()
    purgeTrash().catch(() => {})
    // Daily copy on the phone, once the app has settled.
    const t = setTimeout(() => { import('./lib/phoneCopy').then((m) => m.maybePhoneCopy()).catch(() => {}) }, 15_000)
    return () => clearTimeout(t)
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
      return <PartEdit key="new" cage={route.cage} loc={route.loc} fill={route.fill} machine={route.machine} pn={route.pn} />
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
      return <FindPhoto key={route.machine ?? ''} machine={route.machine} />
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
      return <Due key={`${route.days}-${route.crit}-${route.ghost}`} days={route.days} crit={route.crit} ghost={route.ghost} />
    case 'photowalk':
      return <PhotoWalk key={(route.retake ? 'r' : 'w') + (route.loc ?? '')} retake={route.retake} shelf={route.cage && route.loc !== undefined ? { cage: route.cage, loc: route.loc } : undefined} />
    case 'photocheck':
      return <PhotoCheck />
    case 'dupes':
      return <Dupes />
    case 'more':
      return <More />
    case 'measure':
      return <Measure />
    case 'share':
      return <ShareIn />
    case 'drill':
      return <Drill />
    case 'changes':
      return <Changes />
    case 'todo':
      return <Todo key={route.partId ?? ''} partId={route.partId} />
    case 'vendors':
      return <Vendors />
    case 'vendor':
      return <VendorDetail key={route.name2} name={route.name2} />
    case 'shelf':
      return <Shelf cage={route.cage} loc={route.loc} count={route.count} />
    case 'scan':
      return <Scan key={route.link ? 'link' + route.link : route.streak ? 'streak' : 'scan'} streak={route.streak} link={route.link} />
    case 'lent':
      return <Lent />
    case 'trash':
      return <Trash />
    case 'inbox':
      return <Inbox />
    case 'compare':
      return <Compare key={`${route.a}|${route.b}`} a={route.a} b={route.b} />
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
