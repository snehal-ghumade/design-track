package com.UdharBook.repository;

import com.UdharBook.model.Friend;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface FriendRepository extends JpaRepository<Friend, Long> {
    List<Friend> findByUserIdOrderByCreatedAtDesc(Long userId);
}
