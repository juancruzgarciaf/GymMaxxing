import { useLocation, useNavigate } from "react-router-dom";
import DescubrirRutinas from "./DescubrirRutinas";
import Gimnasios from "./Gimnasios";
import Tendencias from "./Tendencias";
import Atletas from "./Atletas";
import PageHero from "../components/gm/PageHero";
import GmIcon from "../components/gm/GmIcon";
import { stagger } from "../lib/gm";
import type { EntrenamientoResumen, Usuario } from "../types";

type DescubrirProps = {
  usuario: Usuario;
  onOpenProfile?: (username: string) => void;
  onOpenTraining?: (training: EntrenamientoResumen) => void;
  onOpenRoutine?: (routineId: number) => void;
};

type DiscoverBranch = "home" | "rutinas" | "atletas" | "tendencias" | "gimnasios";

const getBranchFromPath = (pathname: string): DiscoverBranch => {
  const branch = pathname.split("/")[2];

  if (branch === "rutinas" || branch === "atletas" || branch === "tendencias" || branch === "gimnasios") {
    return branch;
  }

  return "home";
};

function Descubrir({ usuario, onOpenProfile, onOpenTraining, onOpenRoutine }: DescubrirProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const branch = getBranchFromPath(location.pathname);
  const goHome = () => navigate("/descubrir");

  if (branch === "rutinas") {
    return <DescubrirRutinas usuario={usuario} onBack={goHome} onOpenProfile={onOpenProfile} />;
  }

  if (branch === "atletas") {
    return <Atletas usuario={usuario} onBack={goHome} onOpenProfile={onOpenProfile} />;
  }

  if (branch === "tendencias") {
    return (
      <main className="gm gm-trends">
        <PageHero
          onBack={goHome}
          backLabel="Descubrir"
          eyebrow="Tendencias"
          title="Lo que está moviendo la comunidad"
          subtitle="Rankings en vivo de rutinas, usuarios y entrenamientos. Elegí uno para ver el top 10 completo."
        />

        <Tendencias
          usuario={usuario}
          onOpenProfile={onOpenProfile}
          onOpenTraining={onOpenTraining}
          onOpenRoutine={onOpenRoutine}
        />
      </main>
    );
  }

  if (branch === "gimnasios") {
    return <Gimnasios onBack={goHome} />;
  }

  return (
    <main className="gm gm-discover">
      <PageHero
        eyebrow="Descubrir"
        title="Explorá GymMaxxing"
        subtitle="Rankings, rutinas de la comunidad, gimnasios cerca tuyo y los atletas que más están moviendo la app."
      />

      <section className="gm-bento">
        <button
          type="button"
          className="gm-bento-tile gm-bento-trends gm-reveal"
          style={stagger(3)}
          onClick={() => navigate("/descubrir/tendencias")}
        >
          <span className="gm-bento-art gm-art-bars" aria-hidden="true">
            {[46, 72, 58, 92, 66, 100, 80].map((height, index) => (
              <i key={index} style={stagger(index, { height: `${height}%` })} />
            ))}
          </span>
          <span className="gm-bento-icon">
            <GmIcon name="trend" />
          </span>
          <span className="gm-bento-copy">
            <strong>Tendencias</strong>
            <small>Lo más destacado del momento: rutinas más copiadas, entrenamientos más bancados y los perfiles más seguidos.</small>
          </span>
          <span className="gm-bento-go">
            Ver rankings
            <GmIcon name="arrowRight" />
          </span>
        </button>

        <button
          type="button"
          className="gm-bento-tile gm-bento-routines gm-reveal"
          style={stagger(4)}
          onClick={() => navigate("/descubrir/rutinas")}
        >
          <span className="gm-bento-art gm-art-cards" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="gm-bento-icon">
            <GmIcon name="list" />
          </span>
          <span className="gm-bento-copy">
            <strong>Rutinas de la comunidad</strong>
            <small>Filtrá por músculo o creador, mirá las oficiales y copiá las que te sirvan.</small>
          </span>
          <span className="gm-bento-go">
            Explorar
            <GmIcon name="arrowRight" />
          </span>
        </button>

        <button
          type="button"
          className="gm-bento-tile gm-bento-gyms gm-reveal"
          style={stagger(5)}
          onClick={() => navigate("/descubrir/gimnasios")}
        >
          <span className="gm-bento-art gm-art-map" aria-hidden="true">
            <i />
          </span>
          <span className="gm-bento-icon">
            <GmIcon name="pin" />
          </span>
          <span className="gm-bento-copy">
            <strong>Gimnasios</strong>
            <small>Mapa con los gimnasios cerca tuyo.</small>
          </span>
          <span className="gm-bento-go">
            Abrir mapa
            <GmIcon name="arrowRight" />
          </span>
        </button>

        <button
          type="button"
          className="gm-bento-tile gm-bento-athletes gm-reveal"
          style={stagger(6)}
          onClick={() => navigate("/descubrir/atletas")}
        >
          <span className="gm-bento-art gm-art-faces" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          <span className="gm-bento-icon">
            <GmIcon name="star" />
          </span>
          <span className="gm-bento-copy">
            <strong>Atletas</strong>
            <small>Influencers, coaches y referentes para seguir.</small>
          </span>
          <span className="gm-bento-go">
            Conocerlos
            <GmIcon name="arrowRight" />
          </span>
        </button>
      </section>
    </main>
  );
}

export default Descubrir;
