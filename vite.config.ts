import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import cities from 'cities.json' with { type: 'json' }

// Only the on-demand location module references this reduced GeoNames index.
export default defineConfig({
  plugins: [tailwindcss()],
  define: {
    __INDIA_PLACES__: JSON.stringify(
      cities
        .filter((city) => city.country === 'IN')
        .map((city) => [city.name, Number(city.lat), Number(city.lng)]),
    ),
  },
})
