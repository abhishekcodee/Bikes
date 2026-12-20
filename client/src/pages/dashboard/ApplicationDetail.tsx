import { useParams } from 'react-router-dom'
import { ApplicationView } from '../../components/ApplicationView'

export default function ApplicationDetail() {
  const { id } = useParams()
  return <ApplicationView key={id} id={id!} />
}
