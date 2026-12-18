package com.designtrack.repository;

import com.designtrack.model.ChatMessage;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ChatMessageRepository extends JpaRepository<ChatMessage, Long> {
    List<ChatMessage> findByChannelKeyOrderByCreatedAtAsc(String channelKey);
}
