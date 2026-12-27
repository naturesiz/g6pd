import { BeanPod } from '../BeanPod'
import { foods } from '../foods'

export function Beans() {
  return (
    <div className="wrap page">
      <h1>Baklayı tanı</h1>
      <p>
        Çiğ, pişmiş, kuru ya da konserve fark etmez, <b>bakla yenmez</b>. Yemeğin içinde ne olduğunu
        bilmiyorsan sor.
      </p>
      <ul className="foods">
        {foods.map((f) => (
          <li key={f.slug}>
            {f.photo ? (
              <img src={f.photo} alt={f.name} loading="lazy" />
            ) : (
              <div className="drawing">
                <BeanPod />
              </div>
            )}
            <h2>{f.name}</h2>
            <p>{f.about}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}
