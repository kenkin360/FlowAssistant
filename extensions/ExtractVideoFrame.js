var ExtractVideoFrame=Function.extend(Object, function () {
	var _=this(ExtractVideoFrame);
	ExtractVideoFrame=_[ExtractVideoFrame];

	function ExtractVideoFrame() {
		_['base'].apply(this, arguments);
	}

	_['private'].Base64ToBlob=function (base64, mimeType) {
		let binary=atob(base64);
		let bytes=new Uint8Array(binary.length);
		for (let i=0; i<binary.length; i++) {
			bytes[i]=binary.charCodeAt(i);
		}
		return new Blob([bytes], {type: mimeType||'video/mp4'});
	};

	_['private'].ResolveBlob=async function (args, context) {
		let candidate=args?.video??context?.artifact??null;
		if (candidate?.data instanceof Blob) {
			return {blob: candidate.data, title: args?.title??candidate.title??'Video'};
		}
		if (0<(args?.base64?.length??0)) {
			return {
				blob: _(this).Base64ToBlob(args.base64, args.mimeType??'video/mp4')
				, title: args?.title??'Video'
			};
		}
		if ((0<(candidate?.base64?.length??0))&&(new RegExp('^video/').test(candidate?.mimeType??''))) {
			return {
				blob: _(this).Base64ToBlob(candidate.base64, candidate.mimeType)
				, title: args?.title??candidate.title??'Video'
			};
		}
		let mediaId=args?.mediaId??candidate?.mediaId??null;
		if (0===(mediaId?.length??0)) {
			throw new Error('No video source or mediaId was provided.');
		}
		let content=await Flow.media.getBase64({mediaId: mediaId});
		if (0===(content?.base64?.length??0)) {
			throw new Error('Flow did not return video content for the given mediaId.');
		}
		return {
			blob: _(this).Base64ToBlob(content.base64, content.mimeType??args?.mimeType??'video/mp4')
			, title: args?.title??content.name??'Video'
		};
	};

	_['public'].Run=async function (value, context) {
		let args=value&&typeof value==='object'?value:{};
		let timeSeconds=typeof args.timeSeconds==='number'&&Number.isFinite(args.timeSeconds)&&args.timeSeconds>=0?args.timeSeconds:0;
		let resolved=await _(this).ResolveBlob(args, context);
		let url=URL.createObjectURL(resolved.blob);
		let video=document.createElement('video');
		video.muted=true;
		video.playsInline=true;
		video.preload='auto';
		try {
			await new Promise((resolve, reject) => {
				let onLoaded=() => {
					cleanup();
					resolve();
				};
				let onError=() => {
					cleanup();
					reject(new Error('Failed to load video metadata/data.'));
				};
				let cleanup=() => {
					video.removeEventListener('loadeddata', onLoaded);
					video.removeEventListener('error', onError);
				};
				video.addEventListener('loadeddata', onLoaded);
				video.addEventListener('error', onError);
				video.src=url;
				video.load();
			});
			let duration=Number.isFinite(video.duration)?video.duration:0;
			if ((duration>0)&&(timeSeconds>duration)) {
				throw new Error('Requested time ' + timeSeconds + 's exceeds video duration (' + duration.toFixed(2) + 's).');
			}
			let targetTime=duration>0?Math.min(timeSeconds, Math.max(0, duration-0.001)):timeSeconds;
			if (Math.abs(video.currentTime-targetTime)>0.001) {
				await new Promise((resolve, reject) => {
					let onSeeked=() => {
						cleanup();
						resolve();
					};
					let onError=() => {
						cleanup();
						reject(new Error('Failed to seek video to target time.'));
					};
					let cleanup=() => {
						video.removeEventListener('seeked', onSeeked);
						video.removeEventListener('error', onError);
					};
					video.addEventListener('seeked', onSeeked);
					video.addEventListener('error', onError);
					video.currentTime=targetTime;
				});
			}
			let width=video.videoWidth;
			let height=video.videoHeight;
			if ((width<=0)||(height<=0)) {
				throw new Error('Video dimensions are unavailable.');
			}
			let canvas=document.createElement('canvas');
			canvas.width=width;
			canvas.height=height;
			let output=canvas.getContext('2d');
			if (!output) {
				throw new Error('The 2D canvas context is unavailable.');
			}
			output.drawImage(video, 0, 0, width, height);
			let base64=canvas.toDataURL('image/png').split(',')[1];
			let imageData={
				base64: base64
				, mimeType: 'image/png'
				, width: width
				, height: height
				, title: resolved.title + ' · ' + timeSeconds + 's'
			};
			ExtractVideoFrame.LastImage=imageData;
			return {
				message: 'Extracted frame at ' + targetTime.toFixed(2) + 's (' + width + 'x' + height + ').'
				, timeSeconds: targetTime
				, durationSeconds: duration
				, width: width
				, height: height
				, image: imageData
			};
		}
		finally {
			video.pause();
			video.removeAttribute('src');
			video.load();
			URL.revokeObjectURL(url);
		}
	};

	ExtractVideoFrame.LastImage=null;
	ExtractVideoFrame.Default=new ExtractVideoFrame();
	ExtractVideoFrame.Run=ExtractVideoFrame.Default.Run.bind(ExtractVideoFrame.Default);
	ExtractVideoFrame.Run.Description='Extract a frame from a video at a given timeSeconds. Arguments: timeSeconds (number), optional mediaId, base64, mimeType, title.';
});
