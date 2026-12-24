import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Comment from './Comment'

describe('Comment', () => {
  const comment = {
    _id: 'comment-1',
    content: 'A useful reply',
    author: { _id: 'author-1', name: 'Alice', profilePic: 'alice.png' },
  }
  const classes = {
    comment: 'comment',
    commentAvatar: 'comment-avatar',
    commentAuthor: 'comment-author',
    deleteCommentBtn: 'delete-comment-btn',
    commentContent: 'comment-content',
  }
  const deleteComment = jest.fn()

  const renderComment = (userId = 'other-user') =>
    render(
      <MemoryRouter>
        <Comment props={{ comment, userId, deleteComment, classes }} />
      </MemoryRouter>
    )

  beforeEach(() => deleteComment.mockReset())

  test('renders author, profile link, avatar, and comment content', () => {
    renderComment()

    expect(screen.getByText('Alice').closest('a').getAttribute('href')).toBe('/profile/author-1')
    expect(screen.getByText('A useful reply')).toBeTruthy()
    expect(screen.getByRole('img').getAttribute('src')).toBe('/api/images/alice.png')
    expect(screen.queryByRole('button', { name: 'delete' })).toBeNull()
  })

  test('shows the delete control and invokes deleteComment for the owner', () => {
    renderComment('author-1')

    fireEvent.click(screen.getByRole('button', { name: 'delete' }))
    expect(deleteComment).toHaveBeenCalledWith('comment-1')
  })

  test('hides the delete control when the viewer is not the author', () => {
    renderComment()

    expect(screen.queryByRole('button', { name: 'delete' })).toBeNull()
  })
})
