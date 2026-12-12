import { expect, test } from 'bun:test';
import { newsPosts } from './app.ts';

const track = (n: number) => ({ id: `t${n}`, title: `Titre ${n}`, subtitle: 'Artiste' });

test('one track and one category name themselves; the category opens', () => {
  const posts = newsPosts({ until: '', tracks: [track(1)], trackCount: 1, categories: [{ id: 'c1', name: 'Jazz' }] });
  expect(posts.tracks).toEqual({ title: 'Nouveau morceau', body: 'Titre 1 · Artiste', path: '/' });
  expect(posts.categories).toEqual({ title: 'Nouvelle catégorie', body: 'Jazz', path: '/c/category/c1' });
});

test('many tracks list three titles and count the rest; nothing new posts nothing', () => {
  const page = { until: '', tracks: [1, 2, 3, 4, 5].map(track), trackCount: 31, categories: [] };
  expect(newsPosts(page).tracks.body).toBe('Titre 1, Titre 2, Titre 3 et 28 autres');
  expect(newsPosts({ ...page, tracks: [track(1), track(2)], trackCount: 2 }).tracks.body).toBe('Titre 1 et Titre 2');
  expect(newsPosts(page).categories.title).toBe('');
  expect(newsPosts({ until: '', tracks: [], trackCount: 0, categories: [] }).tracks.title).toBe('');
});
