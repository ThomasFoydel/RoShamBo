import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Post from './Post'

jest.mock('./Comment', () => ({ props }) => (
  <div data-testid="comment">{props.comment.content}</div>
))
jest.mock('./CommentForm', () => ({ props }) => (
  <div data-testid="comment-form" data-post-id={props.postId} data-token={props.token} />
))

describe('Post', () => {
  const post = {
    _id: 'post-1',
    title: 'Test topic',
    content: 'Topic description',
    author: { _id: 'author-1', name: 'Alice', profilePic: 'alice.png' },
    comments: [{ _id: 'comment-1', content: 'A comment' }],
  }
  const classes = {
    post: 'post',
    postAvatar: 'post-avatar',
    authorName: 'author-name',
    deleteBtn: 'delete-btn',
    postTitle: 'post-title',
    postContent: 'post-content',
    comments: 'comments',
  }
  const deletePost = jest.fn()
  const deleteComment = jest.fn()
  const setComments = jest.fn()

  const renderPost = (overrides = {}) =>
    render(
      <MemoryRouter>
        <Post
          props={{
            post,
            setComments,
            token: 'test-token',
            userId: 'other-user',
            deletePost,
            deleteComment,
            isLoggedIn: false,
            classes,
            ...overrides,
          }}
        />
      </MemoryRouter>
    )

  beforeEach(() => {
    deletePost.mockReset()
    deleteComment.mockReset()
    setComments.mockReset()
  })

  test('renders author, profile link, post content, avatar, and comments', () => {
    renderPost()

    expect(screen.getByText('Alice').closest('a').getAttribute('href')).toBe('/profile/author-1')
    expect(screen.getByText('Test topic')).toBeTruthy()
    expect(screen.getByText('Topic description')).toBeTruthy()
    expect(screen.getByRole('img').getAttribute('src')).toBe('/api/images/alice.png')
    expect(screen.getByTestId('comment').textContent).toBe('A comment')
    expect(screen.queryByTestId('comment-form')).toBeNull()
  })

  test('shows the delete control and invokes deletePost for the owner', () => {
    renderPost({ userId: 'author-1' })

    fireEvent.click(screen.getByRole('button', { name: 'delete' }))
    expect(deletePost).toHaveBeenCalledWith('post-1')
  })

  test('hides the delete control when the viewer is not the author', () => {
    renderPost()

    expect(screen.queryByRole('button', { name: 'delete' })).toBeNull()
  })

  test('shows CommentForm for logged-in users with the expected props', () => {
    renderPost({ isLoggedIn: true })

    const form = screen.getByTestId('comment-form')
    expect(form.getAttribute('data-post-id')).toBe('post-1')
    expect(form.getAttribute('data-token')).toBe('test-token')
  })

  test('renders an empty comments section when comments are missing', () => {
    renderPost({ post: { ...post, comments: undefined } })

    expect(screen.queryByTestId('comment')).toBeNull()
  })
})
