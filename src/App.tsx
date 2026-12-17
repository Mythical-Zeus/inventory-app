import { useEffect } from 'react'
import { requestPersistentStorage } from './lib/db'
import { useRoute } from './lib/router'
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
  }, [route.name, 'id' in route ? route.id : ''])

  switch (route.name) {
    case 'part':
      return <PartDetail key={route.id} id={route.id} />
    case 'edit':
      return <PartEdit key={'e' + route.id} id={route.id} />
    case 'new':
      return <PartEdit key="new" />
    case 'settings':
      return <Settings />
    default:
      return <PartList />
  }
}
