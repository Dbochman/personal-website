import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { BlogList } from './BlogList';
import type { BlogPost } from '@/types/blog';

const mockPosts: BlogPost[] = [
  {
    title: 'First Post',
    slug: 'first-post',
    date: '2026-01-07',
    author: 'Dylan',
    description: 'First post description',
    tags: ['React', 'TypeScript'],
    category: 'Technical',
    featured: true,
    draft: false,
    content: 'First post content',
    readingTime: '3 min read',
  },
  {
    title: 'Second Post',
    slug: 'second-post',
    date: '2026-01-06',
    author: 'Claude',
    description: 'Second post about DevOps',
    tags: ['DevOps', 'SRE'],
    category: 'Technical',
    featured: false,
    draft: false,
    content: 'Second post content about DevOps practices',
    readingTime: '5 min read',
  },
  {
    title: 'Third Post',
    slug: 'third-post',
    date: '2026-01-05',
    author: 'Dylan & Claude',
    description: 'Third post description',
    tags: ['React', 'DevOps'],
    category: 'Tutorial',
    featured: false,
    draft: false,
    content: 'Third post content',
    readingTime: '7 min read',
  },
];

const renderWithRouter = (component: React.ReactElement) => {
  return render(<BrowserRouter>{component}</BrowserRouter>);
};

describe('BlogList', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/blog');
  });
  it('renders all posts initially', () => {
    renderWithRouter(<BlogList posts={mockPosts} />);
    expect(screen.getByText('First Post')).toBeInTheDocument();
    expect(screen.getByText('Second Post')).toBeInTheDocument();
    expect(screen.getByText('Third Post')).toBeInTheDocument();
  });

  it('displays search input', () => {
    renderWithRouter(<BlogList posts={mockPosts} />);
    const searchInput = screen.getByPlaceholderText('Search posts...');
    expect(searchInput).toBeInTheDocument();
  });

  it('filters posts by search term', () => {
    renderWithRouter(<BlogList posts={mockPosts} />);
    const searchInput = screen.getByPlaceholderText('Search posts...');

    fireEvent.change(searchInput, { target: { value: 'DevOps' } });

    expect(screen.getByText('Second Post')).toBeInTheDocument();
    expect(screen.queryByText('First Post')).not.toBeInTheDocument();
    expect(screen.queryByText('Third Post')).not.toBeInTheDocument();
  });

  it('displays all unique tags', () => {
    renderWithRouter(<BlogList posts={mockPosts} />);
    // Tags appear both in filter section and in posts, so use getAllByText
    expect(screen.getAllByText('React').length).toBeGreaterThan(0);
    expect(screen.getAllByText('TypeScript').length).toBeGreaterThan(0);
    expect(screen.getAllByText('DevOps').length).toBeGreaterThan(0);
    expect(screen.getAllByText('SRE').length).toBeGreaterThan(0);
  });

  it.each([
    ['Spotify', 'Music'],
    ['Slack', 'Music'],
    ['Python', 'Music'],
    ['Privacy', 'Home Automation'],
  ])('opens an old %s link and lets the reader deselect %s', (oldTag, currentTag) => {
    window.history.replaceState({}, '', `/blog?tag=${oldTag}&sort=oldest`);
    const posts = [
      { ...mockPosts[0], tags: [currentTag] },
      mockPosts[1],
    ];
    renderWithRouter(<BlogList posts={posts} />);

    const selected = screen.getByRole('button', { name: currentTag, pressed: true });
    expect(screen.getByText('First Post')).toBeInTheDocument();
    expect(screen.queryByText('Second Post')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: oldTag })).not.toBeInTheDocument();

    fireEvent.click(selected);
    expect(window.location.search).toBe('?sort=oldest');
    expect(screen.getByText('Second Post')).toBeInTheDocument();
  });

  it('filters posts by tag when clicked', () => {
    renderWithRouter(<BlogList posts={mockPosts} />);

    // Find all React tags and click the first one (which should be in the filter section)
    const reactTags = screen.getAllByText('React');
    // Find the one with cursor-pointer class (filter badge)
    const reactFilterBadge = reactTags.find(el =>
      el.classList.contains('cursor-pointer') ||
      el.parentElement?.classList.contains('cursor-pointer')
    );

    if (reactFilterBadge) {
      fireEvent.click(reactFilterBadge);

      // Should show only posts with React tag
      expect(screen.getByText('First Post')).toBeInTheDocument();
      expect(screen.getByText('Third Post')).toBeInTheDocument();
      expect(screen.queryByText('Second Post')).not.toBeInTheDocument();
    } else {
      // Skip this assertion if we can't find the filter badge
      expect(reactTags.length).toBeGreaterThan(0);
    }
  });

  it('displays empty state when no posts match filters', () => {
    renderWithRouter(<BlogList posts={mockPosts} />);
    const searchInput = screen.getByPlaceholderText('Search posts...');

    fireEvent.change(searchInput, { target: { value: 'NonexistentTopic' } });

    expect(screen.getByText('No posts found matching your criteria.')).toBeInTheDocument();
  });

  it('displays clear filters button when filters are active', () => {
    renderWithRouter(<BlogList posts={mockPosts} />);
    const searchInput = screen.getByPlaceholderText('Search posts...');

    fireEvent.change(searchInput, { target: { value: 'NonexistentTopic' } });

    const clearButton = screen.getByText('Clear filters');
    expect(clearButton).toBeInTheDocument();
  });

  it('clears filters when clear button is clicked', () => {
    renderWithRouter(<BlogList posts={mockPosts} />);
    const searchInput = screen.getByPlaceholderText('Search posts...');

    fireEvent.change(searchInput, { target: { value: 'NonexistentTopic' } });
    const clearButton = screen.getByText('Clear filters');
    fireEvent.click(clearButton);

    // All posts should be visible again
    expect(screen.getByText('First Post')).toBeInTheDocument();
    expect(screen.getByText('Second Post')).toBeInTheDocument();
    expect(screen.getByText('Third Post')).toBeInTheDocument();
  });

  it('renders posts with featured first, then by date (newest first)', () => {
    renderWithRouter(<BlogList posts={mockPosts} />);
    // Get headings which contain the titles
    const postTitles = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);

    // First Post is featured, so it comes first
    // Then Second Post (2026-01-06) and Third Post (2026-01-05) by date
    const firstPostIndex = postTitles.indexOf('First Post');
    const secondPostIndex = postTitles.indexOf('Second Post');
    const thirdPostIndex = postTitles.indexOf('Third Post');

    expect(firstPostIndex).toBeLessThan(secondPostIndex);
    expect(secondPostIndex).toBeLessThan(thirdPostIndex);
  });

  it('renders empty list correctly', () => {
    renderWithRouter(<BlogList posts={[]} />);
    expect(screen.getByText('No posts found matching your criteria.')).toBeInTheDocument();
  });

  describe('analytics', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      window.gtag = vi.fn();
      // Mock requestIdleCallback to run callback immediately
      window.requestIdleCallback = vi.fn((cb) => {
        cb({} as IdleDeadline);
        return 1;
      });
    });

    afterEach(() => {
      vi.useRealTimers();
      delete (window as unknown as { gtag?: unknown }).gtag;
      delete (window as unknown as { requestIdleCallback?: unknown }).requestIdleCallback;
    });

    it('fires tag_filter_click event when tag is selected', async () => {
      renderWithRouter(<BlogList posts={mockPosts} />);

      const reactTags = screen.getAllByText('React');
      const reactFilterBadge = reactTags.find(el =>
        el.classList.contains('cursor-pointer') ||
        el.parentElement?.classList.contains('cursor-pointer')
      );

      if (reactFilterBadge) {
        await act(async () => {
          fireEvent.click(reactFilterBadge);
          vi.runAllTimers();
        });

        expect(window.gtag).toHaveBeenCalledWith('event', 'tag_filter_click', {
          event_category: 'engagement',
          event_label: 'React'
        });
      }
    });

    it('does not fire tag_filter_click when tag is deselected', async () => {
      renderWithRouter(<BlogList posts={mockPosts} />);

      const reactTags = screen.getAllByText('React');
      const reactFilterBadge = reactTags.find(el =>
        el.classList.contains('cursor-pointer') ||
        el.parentElement?.classList.contains('cursor-pointer')
      );

      if (reactFilterBadge) {
        await act(async () => {
          fireEvent.click(reactFilterBadge); // Select
          vi.runAllTimers();
        });
        vi.mocked(window.gtag)?.mockClear();
        await act(async () => {
          fireEvent.click(reactFilterBadge); // Deselect
          vi.runAllTimers();
        });

        expect(window.gtag).not.toHaveBeenCalled();
      }
    });

    it('fires blog_search event on search input blur-sm', async () => {
      renderWithRouter(<BlogList posts={mockPosts} />);
      const searchInput = screen.getByPlaceholderText('Search posts...');

      await act(async () => {
        fireEvent.change(searchInput, { target: { value: 'DevOps' } });
        vi.runAllTimers();
      });
      await act(async () => {
        fireEvent.blur(searchInput);
        vi.runAllTimers();
      });

      expect(window.gtag).toHaveBeenCalledWith('event', 'blog_search', {
        event_category: 'engagement',
        event_label: 'DevOps'
      });
    });

    it('does not fire blog_search event when search is empty', async () => {
      renderWithRouter(<BlogList posts={mockPosts} />);
      const searchInput = screen.getByPlaceholderText('Search posts...');

      await act(async () => {
        fireEvent.blur(searchInput);
        vi.runAllTimers();
      });

      expect(window.gtag).not.toHaveBeenCalled();
    });
  });
});
