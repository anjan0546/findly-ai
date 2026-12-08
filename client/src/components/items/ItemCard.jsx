import { Link } from 'react-router-dom';
import { Calendar, Image as ImageIcon, MapPin } from 'lucide-react';
import { Card } from '../common/Card';
import { Badge } from '../common/Badge';

function getImageSrc(url) {
  if (!url) return null;
  if (url.startsWith('http')) return url;
  const apiBase = import.meta.env.VITE_API_BASE_URL || '';
  const origin = apiBase.replace(/\/api(\/v1)?\/?$/, '');
  return `${origin}${url}`;
}

export function ItemCard({ item }) {
  const isLost = item.type === 'lost';
  const imageSrc = getImageSrc(item.image?.url);

  return (
    <Link to={`/items/${item.id}`} className="block focus-visible:outline-none">
      <Card hoverable className="flex h-full flex-col justify-between p-4">
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Badge variant={isLost ? 'error' : 'success'}>
                {isLost ? 'Lost' : 'Found'}
              </Badge>
              {item.isDemo && <Badge variant="blue">Demo</Badge>}
            </div>
            <Badge variant="neutral" className="capitalize">
              {item.status}
            </Badge>
          </div>

          <div className="mt-3 aspect-video w-full overflow-hidden rounded-xl border border-blue-50 bg-[#F7FAFF]">
            {imageSrc ? (
              <img
                src={imageSrc}
                alt={item.title}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-slate-300">
                <ImageIcon className="h-7 w-7" strokeWidth={1.5} />
              </div>
            )}
          </div>

          <h3 className="mt-3.5 line-clamp-1 text-sm font-semibold text-[#102A56]">
            {item.title}
          </h3>
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">
            {item.description}
          </p>
        </div>

        <div className="mt-4 space-y-2.5 border-t border-blue-50 pt-3">
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1 truncate">
              <MapPin className="h-3.5 w-3.5 text-[#2563EB]" strokeWidth={1.75} />
              {item.location?.zone}
            </span>
            <span className="inline-flex shrink-0 items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} />
              {new Date(item.date).toLocaleDateString()}
            </span>
          </div>

          {item.aiAnalysis?.tags?.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {item.aiAnalysis.tags.slice(0, 3).map((tag) => (
                <Badge key={tag} variant="blue">
                  #{tag}
                </Badge>
              ))}
            </div>
          )}
        </div>
      </Card>
    </Link>
  );
}
